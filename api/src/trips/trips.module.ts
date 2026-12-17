import { RoutesController } from './routes.controller.js';
import { RoutesService } from './routes.service.js';
import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/db.js';
import { TripsService } from './trips.service.js';
import { TripsController } from './trips.controller.js';

@Module({
  imports: [StorageModule],
  providers: [TripsService, RoutesService],
  controllers: [TripsController, RoutesController],
})
export class TripsModule {}
