import { ClubHistoryService } from './club-history.service';
import { ClubMeetingService } from './club-meeting.service';
import { ClubAccessService } from './club-access.service';
import { Module } from '@nestjs/common';
import { BookModule } from '../book/book.module';
import { ClubController } from './club.controller';
import { ClubService } from './club.service';
import { ClubReadingService } from './club-reading.service';

@Module({
  imports: [BookModule],
  exports: [ClubHistoryService],
  controllers: [ClubController],
  providers: [ClubHistoryService, ClubMeetingService, ClubAccessService, ClubService, ClubReadingService],
})
export class ClubModule {}
