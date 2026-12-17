import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { z } from 'zod';
import { Db } from '../storage/db.js';
import { seed } from '../demo/seed.js';
import { candidates, estimate, outside, readCsv } from './rules.js';
import { sample } from '../demo/fixtures.js';
import { dispatch } from '../demo/dispatch.js';

const decision = z.object({
  change: z.number().int(),
  action: z.enum(['approve', 'reopen']),
  driverId: z.string().max(30).optional(),
  note: z.string().trim().max(240).default(''),
});
@Injectable()
export class TripsService implements OnModuleInit {
  constructor(
    private db: Db,
    @InjectQueue('reconcile') private queue: Queue,
  ) {}
  async onModuleInit() {
    // Concurrent replicas may start against an empty database together.
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1815, 1816)`;
      if (!(await tx.rate.count())) await seed(tx);
    });
  }
  async dashboard() {
    const [drivers, trips, events, rate] = await this.db.$transaction(
      [
        this.db.driver.findMany({ orderBy: { name: 'asc' } }),
        this.db.trip.findMany({ orderBy: [{ day: 'desc' }, { id: 'desc' }] }),
        this.db.event.findMany({ take: 60, orderBy: { id: 'desc' } }),
        this.db.rate.findUniqueOrThrow({ where: { id: 'USD' } }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      drivers,
      events,
      rate,
      sample,
      trips: trips.map((t) => ({
        ...t,
        dispatch: dispatch(t),
        amount: t.cents ?? estimate(t.reported, rate.units),
        reasons:
          t.state === 'approved'
            ? []
            : [
                ...(!t.driverId
                  ? [candidates(t.name, drivers).length ? 'Duplicate name' : 'No match']
                  : []),
                ...(outside(t.planned, t.reported) ? ['Distance variance'] : []),
              ],
      })),
    };
  }
  async decide(id: string, body: unknown) {
    const parsed = decision.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Check decision and note.');
    const { change, driverId, action, note } = parsed.data;
    return this.db.$transaction(async (t) => {
      const trip = await t.trip.findUnique({ where: { id } });
      if (!trip) throw new NotFoundException('Trip not found');
      if (change !== trip.change)
        throw new ConflictException('Another reviewer changed this trip. Reload it.');
      const reopening = action === 'reopen';
      if (reopening !== (trip.state === 'approved'))
        throw new ConflictException('Refresh the current status.');
      const rate = await t.rate.findUniqueOrThrow({ where: { id: 'USD' } });
      const people = candidates(trip.name, await t.driver.findMany());
      const selected = driverId || trip.driverId;
      const variance = outside(trip.planned, trip.reported);
      if (!reopening) {
        if (!people.some((p) => p.id === selected))
          throw new BadRequestException('Confirm a matching driver first.');
        const record = dispatch(trip);
        if (record?.driverId && selected !== record.driverId)
          throw new BadRequestException('Choose the driver ID on the dispatch record.');
        if (variance && note.length < 3)
          throw new BadRequestException('Explain the mileage difference.');
      }
      // Reopening a duplicate lets the reviewer correct the employee selection.
      const autoMatch = people.length === 1 ? people[0]!.id : null;
      const result = await t.trip.updateMany({
        where: { id, change },
        data: {
          state: reopening ? (variance || !autoMatch ? 'review' : 'ready') : 'approved',
          change: { increment: 1 },
          driverId: reopening ? autoMatch : selected,
          note: reopening ? '' : note,
          cents: reopening ? null : estimate(trip.reported, rate.units),
        },
      });
      if (!result.count) throw new ConflictException('Trip was updated. Refresh and try again.');
      await t.event.create({
        data: {
          title: id + (reopening ? ' reopened' : ' approved'),
          tripId: id,
          detail: reopening
            ? 'Approval cleared. The next decision will use the current rate.'
            : selected +
              ' · ' +
              trip.name +
              ' · FX ' +
              (rate.units / 10000).toFixed(4) +
              ' ' +
              rate.day +
              (note ? ' · ' + note : ''),
        },
      });
      return { ok: true };
    });
  }
  async enqueue(type: string, body: unknown) {
    let payload: { csv?: string } = {};
    if (type === 'import') {
      const parsed = z.object({ csv: z.string().min(1).max(25000) }).safeParse(body);
      if (!parsed.success) throw new BadRequestException('Provide a CSV up to 25,000 characters.');
      try {
        readCsv(parsed.data.csv);
      } catch (e) {
        throw new BadRequestException(e instanceof Error ? e.message : 'Invalid CSV');
      }
      payload = parsed.data;
    } else if (type !== 'rates') throw new BadRequestException('Unsupported job');
    const job = await this.queue.add(type, payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { count: 50, age: 3600 },
      removeOnFail: { count: 20, age: 3600 },
    });
    return { id: job.id };
  }
  async status(id: string) {
    if (!/^\d+$/.test(id)) throw new BadRequestException();
    const snapshot = await this.queue.getJob(id);
    if (!snapshot) throw new NotFoundException('Job has expired');
    const state = await snapshot.getState();
    // The worker may have committed between getJob and getState. Once it has
    // finished, read the receipt again so the response includes the result.
    const job = state === 'completed' || state === 'failed'
      ? await this.queue.getJob(id)
      : snapshot;
    if (!job) throw new NotFoundException('Job has expired');
    return {
      state,
      queuedAt: job.timestamp,
      startedAt: job.processedOn,
      endedAt: job.finishedOn,
      attempts: job.attemptsMade,
      result: job.returnvalue,
      cause: job.failedReason
        ? 'Could not finish the sync. Your existing data is still available.'
        : null,
    };
  }
}
