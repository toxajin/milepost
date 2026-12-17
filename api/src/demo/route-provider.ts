// Server only. Both applications use the same Essentials request and spending guard.
import { closeSync, openSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { endpoints, isItinerary, isAddressPair, type DriveRequest } from './routes.js';

const endpoint = 'https://routes.googleapis.com/directions/v2:computeRoutes';
// Two isolated ledgers, 500 attempts each. No automatic renewal or reset endpoint.
const slots = 500;
const occupied = /^\d{3}\.used$/;
function reserve(dir: string) {
  try {
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.())
      return false;
    const used = new Set(readdirSync(dir).filter((name) => occupied.test(name)));
    if (used.size >= slots) return false;
    for (let i = 1; i <= slots; i++) {
      const name = String(i).padStart(3, '0') + '.used';
      if (used.has(name)) continue;
      try {
        // Exclusive creation also handles the last slot across concurrent workers.
        closeSync(openSync(join(dir, name), 'wx', 0o600));
        return true;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') return false;
      }
    }
  } catch {
    /* A missing or unwritable ledger must never allow a request. */
  }
  return false;
}

export class RouteProvider {
  readonly #key = process.env.MILEPOST_GOOGLE_ROUTES_KEY?.trim();
  readonly #dir = process.env.MILEPOST_ROUTE_LEDGER;
  readonly #times: number[] = [];
  #pending = false;
  constructor() {
    delete process.env.MILEPOST_GOOGLE_ROUTES_KEY;
    delete process.env.MILEPOST_ROUTE_LEDGER;
  }
  get available() {
    return !!this.#key && !!this.#dir;
  }
  async compare(route: DriveRequest) {
    if (!this.#key || !this.#dir || (!isItinerary(route) && !isAddressPair(route)))
      return { status: 'disabled' } as const;
    const now = Date.now();
    while (this.#times[0] && this.#times[0] <= now - 60000) this.#times.shift();
    if (this.#pending || this.#times.length >= 5 || !reserve(this.#dir))
      return { status: 'limit' } as const;
    this.#pending = true;
    this.#times.push(now);
    const { origin, destination } = isItinerary(route) ? endpoints(route) : route;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(6500),
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.#key,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
        },
        body: JSON.stringify({
          origin: { address: origin },
          destination: { address: destination },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_UNAWARE',
          computeAlternativeRoutes: false,
        }),
      });
      if (!res.ok || Number(res.headers.get('content-length')) > 16384)
        return { status: 'unavailable' } as const;
      const { routes } = await res.json();
      if (!Array.isArray(routes) || routes.length !== 1) return { status: 'unavailable' } as const;
      const { distanceMeters: metres, duration } = routes[0];
      if (
        !Number.isSafeInteger(metres) ||
        metres < 1 ||
        metres > 1000000 ||
        typeof duration !== 'string' ||
        !/^\d{1,6}(?:\.\d+)?s$/.test(duration)
      )
        return { status: 'unavailable' } as const;
      return {
        status: 'ok',
        metres: Number(metres),
        minutes: Math.max(1, Math.round(parseFloat(duration) / 60)),
      } as const;
    } catch {
      // Do not forward or log upstream errors, headers or request details.
      return { status: 'unavailable' } as const;
    } finally {
      this.#pending = false;
    }
  }
}
