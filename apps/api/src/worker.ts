import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

import { createAppConfigModule } from './config/config-module.factory';
import { WorkerModule } from './worker.module';

@Module({
  imports: [createAppConfigModule(), WorkerModule],
})
export class WorkerApplicationModule {}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(
    WorkerApplicationModule,
    { bufferLogs: true },
  );

  app.enableShutdownHooks();

  const logger = app.get(Logger);
  app.useLogger(logger);
  app.flushLogs();

  logger.log('Worker started');
}

void bootstrap();
