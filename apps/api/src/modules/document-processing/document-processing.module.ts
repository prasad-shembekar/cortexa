import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { QUEUE } from '../../common/queue/queue.constants';
import { DocumentProcessingService } from './document-processing.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUE.ATTACHMENT_PROCESSING }),
  ],
  providers: [DocumentProcessingService],
  exports: [DocumentProcessingService, BullModule],
})
export class DocumentProcessingModule {}