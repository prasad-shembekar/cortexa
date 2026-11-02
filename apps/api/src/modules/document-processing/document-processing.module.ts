import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { QUEUE } from '../../common/queue/queue.constants';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUE.ATTACHMENT_PROCESSING })],
  exports: [BullModule],
})
export class DocumentProcessingModule {}
