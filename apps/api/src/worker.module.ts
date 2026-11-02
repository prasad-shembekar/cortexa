import { Module } from '@nestjs/common';

import { LoggerModule } from './common/logger/logger.module';
import { PrismaModule } from './database/prisma/prisma.module';
import { QueueModule } from './common/queue/queue.module';
import { RedisModule } from './common/redis/redis.module';\nimport { StorageModule } from './common/storage/storage.module';\nimport { DocumentProcessingWorkerModule } from './modules/document-processing/document-processing.worker.module';

@Module({
  imports: [LoggerModule, RedisModule, QueueModule, PrismaModule, StorageModule, DocumentProcessingWorkerModule],
})
export class WorkerModule {}
