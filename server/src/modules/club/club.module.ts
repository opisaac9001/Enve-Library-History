import { Module } from '@nestjs/common';
import { BookModule } from '../book/book.module';
import { ClubController } from './club.controller';
import { ClubService } from './club.service';
import { ClubReadingService } from './club-reading.service';

@Module({ imports: [BookModule], controllers: [ClubController], providers: [ClubService, ClubReadingService] })
export class ClubModule {}
