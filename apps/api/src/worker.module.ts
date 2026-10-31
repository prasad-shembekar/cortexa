import { Module } from '@nestjs/common';

import { LoggerModule } from './common/logger/logger.module';
import { PrismaModule } from './database/prisma/prisma.module';
import { QueueModule } from './common/queue/queue.module';
import { RedisModule } from './common/redis/redis.module';

@Module({
  imports: [LoggerModule, RedisModule, QueueModule, PrismaModule],
})
export class WorkerModule {}
