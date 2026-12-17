import savedReports from './traffic-snapshot.json';

// Toronto Police Service, Traffic Collisions. Only a validated date leaves the tab.
export const CITY_API =
  'https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/Traffic_Collisions_Open_Data/FeatureServer/0/query';
export const CITY_DATA =
  'https://www.arcgis.com/home/item.html?id=bc4c72a793014a55a674984ef175a6f3';
export const CITY_TERMS = 'https://www.ontario.ca/page/open-government-licence-ontario';
export type WindowName = 'trip' | 'latest' | `${number}-${number}-${number}`;
export const exampleDay = '2026-09-15';
export const archiveStart = '2014-01-01';
// Verified through the end of Q3 at build time. This is an archive, not a live feed.
export const archiveEnd = '2026-09-30';
const timeZone = 'America/Toronto';
export const torontoDay = (ms = Date.now()) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
export function archiveDate(value: string): value is `${number}-${number}-${number}` {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < archiveStart || value > archiveEnd)
    return false;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
export type Report = {
  category: string;
  key: string;
  at: number;
  label: string;
  x: number;
  y: number;
  km: number;
  lat: number;
  lon: number;
};
export type Feed = {
  reports: Report[];
  checked: number;
  total: number;
  omitted: number;
  partial: boolean;
};
const day = 24 * 60 * 60 * 1000;
// The UTC offset can change during the selected date. Resolve both local
// midnights separately, including Toronto's 23- and 25-hour days.
function midnight(utc: number) {
  const offset = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(utc);
  return utc + ((24 - Number(offset)) % 24) * 3600000;
}

function selectedDate(period: WindowName) {
  if (period === 'latest') return archiveEnd;
  if (period === 'trip') return exampleDay;
  if (!archiveDate(period)) throw Error('Choose a valid day in the Toronto archive.');
  return period;
}
export function windowBounds(period: WindowName) {
  const utc = Date.parse(selectedDate(period) + 'T00:00:00Z');
  return [midnight(utc), midnight(utc + day)];
}
export function feedUrl(period: WindowName) {
  const date = selectedDate(period);
  const next = new Date(Date.parse(date) + day).toISOString().slice(0, 10);
  return (
    CITY_API +
    '?' +
    new URLSearchParams({
      where: `OCC_DATE >= DATE '${date}' AND OCC_DATE < DATE '${next}'`,
      outFields: 'OCC_DATE,OCC_HOUR,NEIGHBOURHOOD_158,LONG_WGS84,LAT_WGS84',
      returnGeometry: 'false',
      resultRecordCount: '500',
      f: 'json',
    })
  );
}
function project([lon, lat]: number[]): [number, number] {
  return [250 + 804 * (lon + 79.38), 200 - 1112 * (lat - 43.72)];
}
// Simplified Gardiner Expressway from Highway 427 to downtown Toronto.
// This is the last part of one possible drive. No driver GPS data is available.
export const corridor = [
  [-79.5451, 43.6145],
  [-79.5302, 43.617],
  [-79.501, 43.6228],
  [-79.4866, 43.6262],
  [-79.4771, 43.6306],
  [-79.4729, 43.6333],
  [-79.4686, 43.6357],
  [-79.4537, 43.6388],
  [-79.4376, 43.6341],
  [-79.4309, 43.6324],
  [-79.4254, 43.6337],
  [-79.4028, 43.6379],
  [-79.3997, 43.6378],
  [-79.3961, 43.638],
  [-79.3833, 43.6405],
].map(project);
function distanceToRoute(x: number, y: number) {
  // Equirectangular projection at 43.72°N. The drawing has approximately 10 units/km.
  return Math.min(
    ...corridor.slice(1).map(([x1, y1], i) => {
      const [x0, y0] = corridor[i];
      const dx = x1 - x0,
        dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) / 10;
    }),
  );
}

// The source separates local date and hour. Handle clock changes and avoid
// inventing minute precision (the repeated hour has no published offset).
const localHour = new Intl.DateTimeFormat('en-CA', { timeZone, hour: '2-digit', hourCycle: 'h23' });
export function parseTraffic(
  raw: unknown,
  period: WindowName,
  now: number,
  truncated = false,
): Feed {
  if (!Array.isArray(raw) || raw.length > 500) throw Error('Unexpected archive data');
  const [start, end] = windowBounds(period);
  const reports: Report[] = [];
  for (const row of raw) {
    if (!row || row.OCC_DATE !== start || !/^(?:[01]?\d|2[0-3])$/.test(String(row.OCC_HOUR)))
      continue;
    const lat = row.LAT_WGS84,
      lon = row.LONG_WGS84;
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < 43.56 ||
      lat > 43.87 ||
      lon < -79.67 ||
      lon > -79.1
    )
      continue;
    const hour = Number(row.OCC_HOUR);
    let at = start + hour * 3600000;
    if (at >= end) at -= 3600000;
    at += (hour - Number(localHour.format(at))) * 3600000;
    if (at < start || at >= end || Number(localHour.format(at)) !== hour) continue;
    const label =
      (typeof row.NEIGHBOURHOOD_158 === 'string' &&
        row.NEIGHBOURHOOD_158.replace(/\s*\(\d+\)$/, '')
          .trim()
          .slice(0, 90)) ||
      'Toronto';
    const [x, y] = project([lon, lat]);
    // Multiple collisions can share a rounded location and hour.
    const key = [at, lat, lon, reports.length].join('/');
    reports.push({
      category: 'Collision',
      key,
      label,
      at,
      x,
      y,
      km: distanceToRoute(x, y),
      lat,
      lon,
    });
  }
  if (raw.length && !reports.length) throw Error('Could not validate Toronto records');
  reports.sort((a, b) => b.at - a.at);
  return {
    reports,
    total: reports.length,
    omitted: raw.length - reports.length,
    checked: now,
    partial: truncated || reports.length < raw.length || raw.length === 500,
  };
}

export const fallback = parseTraffic(savedReports, 'trip', 0);
export const clock = (time: number) =>
  new Date(time).toLocaleTimeString('en-CA', {
    timeZone,
    hour: 'numeric',
    hour12: true,
  });
export const localDate = (time: number) =>
  new Date(time).toLocaleDateString('en-CA', {
    timeZone,
    month: 'short',
    day: 'numeric',
  });
export async function readTraffic(period: WindowName, signal: AbortSignal) {
  const res = await fetch(feedUrl(period), {
    signal,
    method: 'GET',
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!res.ok) throw Error('City data is unavailable');

  const body = await res.json();
  if (!Array.isArray(body?.features) || body.features.length > 500 || body.error)
    throw Error('Invalid archive response');
  return parseTraffic(
    body.features.map((entry: { attributes?: unknown }) => entry?.attributes),
    period,
    Date.now(),
    body.exceededTransferLimit === true,
  );
}
