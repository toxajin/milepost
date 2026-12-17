import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, describe, it, vi, afterEach } from 'vitest';
import { RoutesService } from '../src/trips/routes.service.js';
import { RoutesController } from '../src/trips/routes.controller.js';
import { itineraries, endpoints, isAddressPair, type Itinerary } from '../src/demo/routes.js';
import { demoRows } from '../src/demo/fixtures.js';
import { directionsFrame } from '../../web/lib/directions';
import { readings, stored, TIMES_QUERY } from '../../web/lib/travel';

describe('Public route catalog and two providers', () => {
  let ledger = '';
  function meter() {
    ledger = mkdtempSync(join(tmpdir(), 'milepost-route-test-'));
    vi.stubEnv('MILEPOST_ROUTE_LEDGER', ledger);
  }
  afterEach(() => {
    if (ledger) rmSync(ledger, { recursive: true, force: true });
    ledger = '';
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('uses the same civic stops in every map and server request without a key', () => {
    expect(Object.keys(itineraries).sort()).toEqual(demoRows.map((row) => row.route).sort());
    for (const row of demoRows) {
      const route = row.route as Itinerary;
      const pair = endpoints(route);
      const url = new URL(directionsFrame(pair));
      expect(url.origin + url.pathname).toBe('https://www.google.com/maps');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        saddr: pair.origin,
        daddr: pair.destination,
        dirflg: 'd',
        output: 'embed',
      });
      expect(isAddressPair(pair)).toBe(true);
      expect(itineraries[route]).toBe(row.planned);
    }
  });
  it('keeps the Ontario example aligned with its original report', () => {
    expect(endpoints('Niagara Falls to Toronto')).toEqual({
      origin: '4310 Queen St, Niagara Falls, ON, Canada',
      destination: '100 Queen St W, Toronto, ON, Canada',
    });
    expect(demoRows.find((row) => row.id === 'TR-1814')).toMatchObject({
      route: 'Niagara Falls to Toronto',
      planned: 130,
      reported: 147,
      day: '2026-09-15',
    });
  });
  it('only asks the separate Calgary feed for four columns', () => {
    expect(stored.length).toBe(68);
    expect(new URL(TIMES_QUERY).searchParams.get('$select')).toBe(
      'road_segment,corridor,travel_time_mins,last_update',
    );
  });
  it('validates time ranges, rejects oversized feeds and keeps the newest observation', () => {
    const base = {
      road_segment: 'NB A: B to C',
      corridor: 'A',
      last_update: '2026-12-16T12:00:00.000',
      travel_time_mins: '9',
    };
    expect(
      readings([
        base,
        { ...base, last_update: '2026-12-16T13:00:00', travel_time_mins: '10' },
        base,
        { ...base, travel_time_mins: '-1' },
      ]),
    ).toEqual([
      { segment: base.road_segment, corridor: 'A', minutes: 10, stamp: '2026-12-16T13:00:00' },
    ]);
    expect(() => readings([null, { ...base, travel_time_mins: '0' }])).toThrow();
    expect(() => readings(Array(251).fill(base))).toThrow();
  });
  it('makes no external call on missing credentials, foreign origin or off-catalog input', async () => {
    vi.stubEnv('MILEPOST_GOOGLE_ROUTES_KEY', '');
    const network = vi.fn();
    vi.stubGlobal('fetch', network);
    const svc = new RoutesService();
    const controller = new RoutesController(svc);
    const sample = { route: 'Niagara Falls to Toronto' };
    expect(controller.status()).toEqual({ available: false });
    expect(() =>
      controller.compare('https://cardata-interview.knota.ca', 'route', sample),
    ).toThrow();
    expect(() => controller.compare('http://localhost:3000', '', sample)).toThrow();
    await expect(controller.compare('http://localhost:3000', 'route', sample)).resolves.toEqual({
      status: 'disabled',
    });
    for (const route of ['__proto__', 'random location', 'constructor'])
      await expect(svc.compare({ route })).rejects.toThrow();
    await expect(svc.compare({ ...sample, name: 'test' })).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
  });
  it('only passes a key in the provider header, masks fields and drops upstream error details', async () => {
    meter();
    const testValue = 'temporary-vitest-marker';
    vi.stubEnv('MILEPOST_GOOGLE_ROUTES_KEY', testValue);
    const network = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ routes: [{ duration: '3600s', distanceMeters: 50000, extra: testValue }] }),
      )
      .mockResolvedValueOnce(Response.json({ routes: [] }))
      .mockRejectedValue(Error(testValue));
    vi.stubGlobal('fetch', network);
    const svc = new RoutesService();
    expect(process.env.MILEPOST_GOOGLE_ROUTES_KEY).toBeUndefined();
    const sample = { route: 'Niagara Falls to Toronto' };
    expect(await svc.compare(sample)).toEqual({ status: 'ok', minutes: 60, metres: 50000 });
    const [url, config] = network.mock.calls[0]!;
    expect(url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(config.headers['X-Goog-Api-Key']).toEqual(testValue);
    expect(config.headers['X-Goog-FieldMask']).toBe('routes.distanceMeters,routes.duration');
    expect(config.body).not.toContain(testValue);
    expect(JSON.parse(config.body)).toMatchObject({
      origin: { address: '4310 Queen St, Niagara Falls, ON, Canada' },
      destination: { address: '100 Queen St W, Toronto, ON, Canada' },
      routingPreference: 'TRAFFIC_UNAWARE',
      computeAlternativeRoutes: false,
    });
    expect(config.redirect).toBe('error');
    for (let i = 0; i < 4; i++)
      expect(await svc.compare(sample)).toEqual({ status: 'unavailable' });
    await expect(svc.compare(sample)).rejects.toThrow('limit');
    expect(network).toHaveBeenCalledTimes(5);
    expect(readdirSync(ledger)).toHaveLength(5);
  });

  it('accepts just the two street addresses and uses the same meter as samples', async () => {
    meter();
    const pair = {
      origin: '301 Front St W, Toronto, ON',
      destination: '290 Bremner Blvd, Toronto, ON',
    };
    for (const name of Object.keys(itineraries) as Itinerary[])
      expect(isAddressPair(endpoints(name))).toBe(true);
    vi.stubEnv('MILEPOST_GOOGLE_ROUTES_KEY', 'temporary-vitest-marker');
    const network = vi
      .fn()
      .mockResolvedValue(Response.json({ routes: [{ distanceMeters: 3950, duration: '489s' }] }));
    vi.stubGlobal('fetch', network);
    const svc = new RoutesService();
    for (const invalid of [
      { ...pair, driver: 'D-218' },
      { ...pair, destination: pair.origin },
      { ...pair, origin: 'https://example.com' },
      { ...pair, destination: '900 Park\nLane' },
      { ...pair, origin: 'X'.repeat(121) },
      { origin: pair.origin },
      { ...pair, destination: { lat: 20, lng: 12 } },
      { ...pair, origin: 'example.com' },
      { ...pair, origin: '=CMD()' },
    ])
      await expect(svc.compare(invalid)).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
    expect(readdirSync(ledger)).toHaveLength(0);
    await expect(svc.compare(pair)).resolves.toEqual({ status: 'ok', metres: 3950, minutes: 8 });
    expect(readdirSync(ledger)).toHaveLength(1);
    expect(JSON.parse(network.mock.calls[0]![1].body)).toEqual({
      origin: { address: pair.origin },
      destination: { address: pair.destination },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      computeAlternativeRoutes: false,
    });
  });

  it('shares a hard cap across processes, restarts and upstream failures', async () => {
    meter();
    const network = vi.fn().mockRejectedValue(Error('timeout'));
    vi.stubGlobal('fetch', network);
    for (let i = 1; i < 500; i++)
      writeFileSync(join(ledger, String(i).padStart(3, '0') + '.used'), '');
    const compare = () => {
      vi.stubEnv('MILEPOST_GOOGLE_ROUTES_KEY', 'test-only');
      vi.stubEnv('MILEPOST_ROUTE_LEDGER', ledger);
      return new RoutesService().compare({ route: 'Toronto to Barrie' });
    };
    const results = await Promise.allSettled([compare(), compare()]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    await expect(compare()).rejects.toThrow('limit');
    expect(readdirSync(ledger)).toHaveLength(500);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('fails closed if the usage directory is missing', async () => {
    meter();
    vi.stubEnv('MILEPOST_GOOGLE_ROUTES_KEY', 'test-only');
    vi.stubEnv('MILEPOST_ROUTE_LEDGER', join(ledger, 'absent'));
    const network = vi.fn();
    vi.stubGlobal('fetch', network);
    await expect(
      new RoutesService().compare({ route: 'Toronto to St. Catharines' }),
    ).rejects.toThrow('limit');
    expect(network).not.toHaveBeenCalled();
  });
});
