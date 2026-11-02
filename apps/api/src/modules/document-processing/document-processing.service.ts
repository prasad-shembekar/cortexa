import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import { QUEUE } from '../../common/queue/queue.constants';

@Injectable()
export class DocumentProcessingService {
  constructor(
    @InjectQueue(QUEUE.ATTACHMENT_PROCESSING)
    private readonly queue: Queue,
  ) {}

  async enqueue(attachmentId: string, userId: string): Promise<void> {
    await this.queue.add(
      'extract-document',
      { attachmentId, userId },
      {
        jobId: attachmentId,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 86400, count: 1000 },
        removeOnFail: { age: 604800 },
      },
    );
  }
}
