import { Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client.js';
import { BullModule } from '@nestjs/bullmq';

@Injectable()
export class Db extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString:
          process.env.DATABASE_URL ?? 'postgresql://miles:local-miles@127.0.0.1:55438/postgres',
      }),
    });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? '127.0.0.1',
        port: Number(process.env.REDIS_PORT ?? 56389),
      },
      prefix: 'milepost',
    }),
    BullModule.registerQueue({ name: 'reconcile' }),
  ],
  providers: [Db],
  exports: [Db, BullModule],
})
export class StorageModule {}
