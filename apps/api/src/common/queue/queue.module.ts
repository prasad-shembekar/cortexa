import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { RedisService } from '../redis/redis.module';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        connection: redisService,
      }),
    }),
  ],
})
export class QueueModule {}
