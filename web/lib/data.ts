export type State = 'review' | 'ready' | 'approved';
export type Driver = { id: string; team: string; name: string };
export type Trip = {
  id: string;
  day: string;
  name: string;
  driverId: string | null;
  planned: number;
  reported: number;
  state: State;
  reasons: string[];
  route: string;
  note: string;
  change: number;
  version: number;
  amount: number;
  dispatch?: { text: string; driverId?: string };
};
export type Data = {
  trips: Trip[];
  drivers: Driver[];
  events: { id: number; title: string; detail: string; at: string; tripId: string | null }[];
  rate: { day: string; units: number; source: string };
  sample: string;
};
export const labels = {
  all: 'All trips',
  review: 'Needs review',
  ready: 'Ready',
  approved: 'Approved',
};
export const cash = (c: number) =>
  '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const date = (day: string, year = false) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
export const key = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ');
export const initials = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
export { api, isWalkthrough, requestPlan } from './transport';
export function download(name: string, raw: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([raw], { type: 'text/csv;charset=utf-8' }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportTrips(trips: Trip[]) {
  const field = (input: string | number) => {
    const s = String(input);
    return '"' + (/^[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  };
  const rows = trips.map((t) =>
    [
      t.id,
      t.day,
      t.name,
      t.driverId ?? '',
      t.route,
      t.planned,
      t.reported,
      labels[t.state],
      (t.amount / 100).toFixed(2),
    ]
      .map(field)
      .join(','),
  );
  download(
    'milepost-review.csv',
    'id,day,name,driver_id,route,planned_km,reported_km,status,estimated_cad\n' + rows.join('\n'),
  );
}

/** Finance gets only reconciled IDs, distances and the amount frozen on approval. */
export function approvedTrips(trips: Trip[]) {
  return trips.filter(
    (t): t is Trip & { driverId: string } => t.state === 'approved' && !!t.driverId,
  );
}

export function financeRows(trips: Trip[]) {
  return approvedTrips(trips).map((t) => ({
    trip_id: t.id,
    driver_id: t.driverId,
    day: t.day,
    reported_km: t.reported,
    estimated_cad: (t.amount / 100).toFixed(2),
  }));
}

export function downloadFinance(trips: Trip[]) {
  const rows = financeRows(trips);
  if (!rows.length) return;
  // IDs are constrained by the source schema and the driver directory.
  const header = Object.keys(rows[0]).join(',');
  download(
    'milepost-finance.csv',
    [header, ...rows.map((r) => Object.values(r).join(','))].join('\r\n'),
  );
}
