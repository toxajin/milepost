import { type Prisma } from '../generated/client.js';
import { type Input, assess, revision } from '../trips/rules.js';

// All rows and the audit event commit together. A retry sees prior source revisions.
export async function importTrips(t: Prisma.TransactionClient, rows: Input[]) {
  const people = await t.driver.findMany();
  const result = { new: 0, updated: 0, unchanged: 0, locked: 0, stale: 0, conflict: 0 };
  const decisions: {
    id: string;
    version: number;
    previous: number | null;
    outcome: keyof typeof result;
  }[] = [];
  for (const row of rows) {
    const old = await t.trip.findUnique({ where: { id: row.id } });
    const mode = revision(old, row);
    decisions.push({
      id: row.id,
      version: row.version,
      previous: old?.version ?? null,
      outcome: mode,
    });
    result[mode]++;
    if (mode !== 'new' && mode !== 'updated') continue;
    const data = { ...row, ...assess(row, people), note: '', cents: null };
    if (!old) await t.trip.create({ data });
    else
      await t.trip.update({ where: { id: row.id }, data: { ...data, change: { increment: 1 } } });
  }
  const message = Object.entries(result)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => n + ' ' + k)
    .join(' · ');
  if (result.new || result.updated)
    await t.event.create({ data: { title: 'Route report imported', detail: message } });
  return { message, ...result, decisions };
}
