import { Module } from '@nestjs/common';
import { Database } from '../../infrastructure/database/database';
import { FacilitiesService } from './application/facilities.service';
import { FacilitySearch } from './domain/facility-search';
import {
  AmenitiesController,
  FacilitiesController,
  SearchQueryPipe,
} from './http/facilities.controller';
import { PostgresFacilitySearch } from './infrastructure/postgres-facility-search';

@Module({
  controllers: [FacilitiesController, AmenitiesController],
  providers: [
    FacilitiesService,
    SearchQueryPipe,
    // The one line that decides which search backend serves traffic.
    {
      provide: FacilitySearch,
      inject: [Database],
      useFactory: (db: Database) => new PostgresFacilitySearch(db),
    },
  ],
})
export class FacilitiesModule {}
