import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { writeFile } from 'node:fs/promises';
import { Db, StorageModule } from '../storage/db.js';
import { latestRate, readCsv } from '../trips/rules.js';
import { importTrips } from './imports.js';

@Processor('reconcile', { concurrency: 2 })
class ImportWorker extends WorkerHost {
  constructor(private db: Db) {
    super();
  }
  async heartbeat() {
    if (!this.worker.isRunning()) return;
    await writeFile('/tmp/worker-live', '1');
    await this.worker.waitUntilReady();
    await this.db.$queryRaw`SELECT 1`;
    await writeFile('/tmp/worker-ready', '1');
  }
  async process(job: Job<{ csv?: string }>) {
    if (job.name === 'import') {
      const rows = readCsv(job.data.csv!);
      return this.db.$transaction((t) => importTrips(t, rows), {
        isolationLevel: 'Serializable',
        timeout: 15000,
      });
    }
    if (job.name !== 'rates') throw new Error('Unknown task');
    // Only a fixed public rate series leaves the app. No driver or trip fields.
    const res = await fetch(
      'https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=30',
      { signal: AbortSignal.timeout(6500) },
    );
    if (!res.ok) throw new Error('Rate provider returned ' + res.status);
    const value = latestRate(await res.json());
    return this.db.$transaction(
      async (t) => {
        const previous = await t.rate.findUniqueOrThrow({ where: { id: 'USD' } });
        if (previous.day > value.day)
          return { message: 'An older rate was ignored. Existing rate kept.' };
        await t.rate.update({ where: { id: 'USD' }, data: { ...value, source: 'valet' } });
        const message = '1 USD = ' + (value.units / 10000).toFixed(4) + ' CAD · ' + value.day;
        await t.event.create({ data: { title: 'Bank of Canada synchronized', detail: message } });
        return { message };
      },
      { isolationLevel: 'Serializable' },
    );
  }
}
@Module({ imports: [StorageModule], providers: [ImportWorker] })
class WorkerModule {}
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
if (process.env.WORKER_PROBES === '1') {
  const worker = app.get(ImportWorker);
  const tick = async () => {
    try {
      await worker.heartbeat();
    } catch {
      /* A stale readiness heartbeat removes this replica from service. */
    } finally {
      setTimeout(tick, 5000).unref();
    }
  };
  void tick();
}
