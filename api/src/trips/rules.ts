import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { addressPairFromLabel } from '../demo/routes.js';

export const roster = [
  ['D-105', 'Lisa Su', 'Metro'],
  ['D-218', 'Sam Altman', 'North'],
  ['D-346', 'Jensen Huang', 'Metro'],
  ['D-194', 'Grace Hopper', 'West'],
  ['D-122', 'Sam Altman', 'South'],
  ['D-198', 'Tim Cook', 'South'],
  ['D-304', 'Ada Lovelace', 'North'],
  ['D-210', 'Linus Torvalds', 'West'],
  ['D-148', 'Satya Nadella', 'Metro'],
].map(([id, name, team]) => ({ id: id!, name: name!, team: team! }));

export const matchName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export function candidates<T extends { name: string }>(name: string, people: T[]) {
  return people.filter((d) => matchName(d.name) === matchName(name));
}
export const outside = (plan: number, km: number) => Math.abs(km - plan) * 10 > plan;
export const estimate = (km: number, units: number) => Math.round((km * 58 * units) / 10000);
export const columns = 'id,version,day,name,route,planned,reported';
const row = z
  .object({
    id: z.string().regex(/^TR-[0-9]{4,8}$/),
    version: z.coerce.number().int().min(1).max(999999),
    day: z.iso.date(),
    name: z.string().trim().min(1).max(55),
    route: z
      .string()
      .trim()
      .min(1)
      .max(243)
      .refine((v) => v.length <= 85 || !!addressPairFromLabel(v)),
    planned: z.coerce.number().int().positive().max(2500),
    reported: z.coerce.number().int().positive().max(2500),
  })
  .strict();
export type Input = z.infer<typeof row>;
export function readCsv(text: string): Input[] {
  const raw = parse(text, {
    columns: (header: string[]) => {
      if (header.join(',') !== columns || header.length !== 7)
        throw new Error('Use the seven sample columns in the same order.');
      return header;
    },
    trim: true,
    skip_empty_lines: true,
    bom: true,
  });
  if (!raw.length || raw.length > 100) throw new Error('Use 1 to 100 rows.');
  const seen = new Set<string>();
  return raw.map((obj: unknown, i: number) => {
    const r = row.safeParse(obj);
    if (!r.success)
      throw new Error(
        'Check row ' +
          (i + 2) +
          ' and the sample headers. Use positive whole kilometres and a TR-0000 style ID.',
      );
    if (seen.has(r.data.id)) throw new Error('Duplicate trip in file: ' + r.data.id);
    seen.add(r.data.id);
    return r.data;
  });
}
export function assess(r: Input, drivers: typeof roster) {
  const found = candidates(r.name, drivers);
  return {
    driverId: found.length === 1 ? found[0]!.id : null,
    state: found.length !== 1 || outside(r.planned, r.reported) ? 'review' : 'ready',
  };
}
export function revision(old: (Input & { state: string }) | null, incoming: Input) {
  if (!old) return 'new';
  if (incoming.version < old.version) return 'stale';
  if (incoming.version === old.version) {
    if ((Object.keys(incoming) as (keyof Input)[]).some((k) => old[k] !== incoming[k]))
      return 'conflict';
    return 'unchanged';
  }
  return old.state === 'approved' ? 'locked' : 'updated';
}
export function latestRate(body: unknown) {
  const { observations } = z
    .object({
      observations: z
        .array(
          z.object({
            d: z.iso.date(),
            FXUSDCAD: z.object({ v: z.coerce.number().positive().lt(10) }),
          }),
        )
        .min(1),
    })
    .parse(body);
  const newest = observations.sort((a, b) => b.d.localeCompare(a.d))[0]!;
  return { day: newest.d, units: Math.round(newest.FXUSDCAD.v * 10000) };
}
