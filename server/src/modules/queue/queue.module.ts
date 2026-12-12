import { Module } from '@nestjs/common';

import { ScannerModule } from '../scanner/scanner.module';
import { QueueController } from './queue.controller';
import { QueueService } from './queue.service';

@Module({
  imports: [ScannerModule],
  controllers: [QueueController],
  providers: [QueueService],
})
export class QueueModule {}
