import { readCsv, revision, type Input } from '../trips/rules.js';
import { demoRows, sample } from './fixtures.js';

const examples = [...demoRows, ...readCsv(sample)];
const evidence: Record<string, { text: string; driverId?: string }> = {
  'TR-1815': { text: 'North team · Driver D-218', driverId: 'D-218' },
  'TR-1816': { text: 'South team · Driver D-122', driverId: 'D-122' },
  'TR-1810': { text: 'Dispatch cancelled the final stop. The driver returned 41 km early.' },
  'TR-1814': { text: 'Dispatch confirmed an extra stop in Burlington that added 17 km.' },
};

// Only exact synthetic input revisions have dispatch evidence. A correction
// that reuses an ID must not silently inherit another route's evidence.
export function dispatch(trip: Input) {
  const initial = examples.find((row) => row.id === trip.id);
  if (!initial || revision({ ...trip, state: 'review' }, initial) !== 'unchanged') return undefined;
  return evidence[trip.id];
}
