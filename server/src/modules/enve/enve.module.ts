import { Module } from '@nestjs/common';

import { ClubModule } from '../club/club.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { EnveController } from './enve.controller';
import { EnveService } from './enve.service';

@Module({
  imports: [ClubModule, DashboardModule],
  controllers: [EnveController],
  providers: [EnveService],
})
export class EnveModule {}
