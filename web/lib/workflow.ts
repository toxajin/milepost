import { Data, Trip, cash, key } from './data';

export type Run = {
  id: string;
  type: 'rates' | 'import';
  state: string;
  http: number;
  sample: boolean;
  attempts?: number;
  queuedAt?: number;
  startedAt?: number;
  endedAt?: number;
  cause?: string;
  result?: {
    message: string;
    unchanged?: number;
    decisions?: { id: string; version: number; previous: number | null; outcome: string }[];
  };
};
export type Panel =
  | 'trip'
  | 'add'
  | 'times'
  | 'history'
  | 'terms'
  | 'finance'
  | 'traffic'
  | 'profile'
  | 'import'
  | 'rate'
  | 'mcp'
  | 'guide'
  | 'inspect'
  | 'architecture'
  | null;
export type View = 'Mileage review' | 'Drivers' | 'Activity' | 'Integrations';

export const sum = (trips: Trip[]) => cash(trips.reduce((n, t) => n + t.amount, 0));
export const totalKm = (trips: Trip[]) =>
  trips.reduce((n, t) => n + t.reported, 0).toLocaleString('en-CA');
export const route = (t: Trip) => t.route.replace(' to ', ' → ');
export const difference = (t: Trip) =>
  Math.abs(t.reported - t.planned) + ' km ' + (t.reported < t.planned ? 'under' : 'over') + ' plan';
export function reason(t: Trip) {
  if (t.state === 'approved') return 'Approved';
  if (t.state === 'ready') return 'Ready to approve';
  return [
    t.reasons.includes('Duplicate name')
      ? '2 drivers match'
      : t.reasons.includes('No match')
        ? 'No driver match'
        : '',
    t.reasons.includes('Distance variance') ? difference(t) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const evidence = (t: Trip) => t.dispatch?.text;
export const canReview = (d: Data, t: Trip) => d.drivers.some((p) => key(p.name) === key(t.name));
export function workflow(data: Data, replayed: boolean) {
  const flags = data.trips.filter((t) => t.state === 'review' && canReview(data, t));
  const match = flags.find((t) => t.id === 'TR-1815' && evidence(t));
  const variance = flags.find((t) => t.id === 'TR-1810' && evidence(t));
  const imported = ['TR-1816', 'TR-1817'].every((id) => data.trips.some((t) => t.id === id));
  const next = !imported
    ? 'import'
    : match
      ? 'match'
      : variance
        ? 'variance'
        : !replayed
          ? 'replay'
          : 'finish';
  return { next, match, variance, imported, flags } as const;
}
