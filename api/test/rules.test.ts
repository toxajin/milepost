import { describe, it, expect } from 'vitest';
import {
  readCsv,
  assess,
  estimate,
  latestRate,
  outside,
  revision,
  roster,
  columns,
} from '../src/trips/rules.js';
import { demoRows, sample } from '../src/demo/fixtures.js';
import { dispatch } from '../src/demo/dispatch.js';
const [corrected, duplicate, tim] = readCsv(sample);
describe('Driver review', () => {
  it('distinguishes the two synthetic same-name assignments', () => {
    expect(dispatch(demoRows[0]!)?.driverId).toBe('D-218');
    expect(dispatch(duplicate!)?.driverId).toBe('D-122');
  });
  it('does not reuse fictional evidence for a different report or revision', () => {
    expect(dispatch({ ...duplicate!, route: 'An unrelated route' })).toBeUndefined();
    expect(dispatch({ ...duplicate!, version: 2 })).toBeUndefined();
    expect(dispatch(corrected!)).toBeUndefined();
  });
  it('leaves both unknown and duplicate names unresolved', () => {
    for (const name of ['not in the roster', ' SAM   Altman '])
      expect(assess({ ...duplicate!, name }, roster)).toEqual({
        state: 'review',
        driverId: null,
      });
  });
  it('recognizes an unambiguous name even with irregular spacing', () => {
    expect(assess({ ...tim!, name: ' tim  COOK ' }, roster)).toEqual({
      state: 'ready',
      driverId: 'D-198',
    });
  });
  it('requires a note above 10 percent in either direction', () => {
    expect([89, 90, 110, 111].map((n) => outside(100, n))).toEqual([true, false, false, true]);
  });
});
describe('CSV integrity', () => {
  it('rejects duplicate records and repeated header fields', () => {
    expect(() => readCsv(sample + '\n' + sample.split('\n')[1])).toThrow(/Duplicate/);
    expect(() => readCsv(columns + ',name\n' + sample.split('\n')[1] + ',Bob')).toThrow(/seven/);
  });
  it('rejects invalid dates and distances', () => {
    expect(() => readCsv(sample.replace('2026-09-15', '2026-02-30'))).toThrow();
    expect(() => readCsv(sample.replace('146,147', '146,-1'))).toThrow();
  });
  it('distinguishes a replay from conflicting data', () => {
    const old = { ...corrected!, state: 'ready' };
    expect(revision(old, corrected!)).toBe('unchanged');
    expect(revision(old, { ...corrected!, planned: 23 })).toBe('conflict');
    expect(revision(old, { ...corrected!, version: 1 })).toBe('stale');
  });
  it('applies a new revision only to an open trip', () => {
    const old = { ...corrected!, version: 1 };
    expect(revision({ ...old, state: 'approved' }, corrected!)).toBe('locked');
    expect(revision({ ...old, state: 'review' }, corrected!)).toBe('updated');
    expect(revision(null, corrected!)).toBe('new');
  });
});
describe('Valet API', () => {
  it('chooses the newest valid date independent of ordering', () => {
    expect(
      latestRate({
        observations: [
          { d: '2026-12-15', FXUSDCAD: { v: '1.4412' } },
          { d: '2026-12-14', FXUSDCAD: { v: '1.4100' } },
        ],
      }),
    ).toEqual({ day: '2026-12-15', units: 14412 });
  });
  it('rejects malformed observations', () => {
    expect(() => latestRate({ observations: [] })).toThrow();
    expect(() =>
      latestRate({ observations: [{ d: '2026-12-15', FXUSDCAD: { v: 'oops' } }] }),
    ).toThrow();
  });
  it('rounds once to the nearest CAD cent', () => expect(estimate(71, 14412)).toBe(5935));
});
