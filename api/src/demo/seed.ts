import { type Prisma } from '../generated/client.js';
import { assess, estimate, roster } from '../trips/rules.js';
import { demoRows } from './fixtures.js';

export async function seed(t: Prisma.TransactionClient) {
  const rate = { id: 'USD', units: 14412, day: '2026-12-15', source: 'snapshot' };
  await t.rate.create({ data: rate });
  await t.driver.createMany({ data: roster });
  for (const [i, row] of demoRows.entries()) {
    const match = assess(row, roster);
    const approved = i >= 7 || i === 3;
    await t.trip.create({
      data: {
        ...row,
        ...match,
        ...(approved
          ? {
              state: 'approved',
              cents: estimate(row.reported, rate.units),
              note: 'Approved in the example batch.',
            }
          : {}),
      },
    });
  }
  await t.event.create({
    data: {
      title: 'Sample workspace loaded',
      detail: '17 trips from 9 drivers. Three exceptions need review.',
    },
  });
}
