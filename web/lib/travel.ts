import saved from './travel-snapshot.json';

// City of Calgary, Travel Times. The source publishes a local clock without an offset.
export const TIMES_URL = 'https://data.calgary.ca/resource/aeb8-fh2w.json';
export const TIMES_DATA = 'https://data.calgary.ca/d/aeb8-fh2w';
export const TIMES_QUERY =
  TIMES_URL +
  '?' +
  new URLSearchParams({
    $select: 'road_segment,corridor,travel_time_mins,last_update',
    $limit: '250',
  });
export type Reading = { segment: string; corridor: string; minutes: number; stamp: string };
export function readings(source: unknown): Reading[] {
  if (!Array.isArray(source) || source.length > 250) throw Error('Unexpected road list');
  const rows = new Map<string, Reading>();
  for (const r of source) {
    if (
      !r ||
      typeof r.road_segment !== 'string' ||
      typeof r.corridor !== 'string' ||
      !r.corridor.trim() ||
      r.corridor.length > 80 ||
      !r.road_segment.trim() ||
      r.road_segment.length > 180 ||
      typeof r.last_update !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(r.last_update) ||
      !Number.isFinite(Date.parse(r.last_update + 'Z')) ||
      !['string', 'number'].includes(typeof r.travel_time_mins) ||
      !/^\d{1,3}$/.test(String(r.travel_time_mins))
    )
      continue;
    const minutes = Number(r.travel_time_mins);
    if (minutes < 1 || minutes > 360) continue;
    const segment = r.road_segment.trim().replace(/\s+/g, ' ');
    if ((rows.get(segment)?.stamp ?? '') >= r.last_update) continue;
    rows.set(segment, { segment, corridor: r.corridor.trim(), minutes, stamp: r.last_update });
  }
  if (!rows.size) throw Error('No valid times');
  return [...rows.values()].sort((a, b) => a.segment.localeCompare(b.segment));
}
export const stored = readings(saved);
export const timestamp = (stamp: string) =>
  new Date(stamp + 'Z').toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
export function roadText(r: Reading) {
  const [lead, ...rest] = r.segment.split(':');
  const heading = lead
    .replace(/^NB /, 'Northbound ')
    .replace(/^SB /, 'Southbound ')
    .replace(/^EB /, 'Eastbound ')
    .replace(/^WB /, 'Westbound ')
    .replace(/\bTr\b/, 'Trail');
  return { heading, section: rest.join(':').trim().replace(' to ', ' → ') };
}
export async function readTimes(signal: AbortSignal) {
  const res = await fetch(TIMES_QUERY, {
    signal,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  if (!res.ok) throw Error('Travel times unavailable');
  return readings(await res.json());
}
