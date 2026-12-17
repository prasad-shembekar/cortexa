import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { LoggerModule } from './common/logger/logger.module';
import { SecurityModule } from './common/security';
import { RedisModule } from './common/redis/redis.module';
import { QueueModule } from './common/queue/queue.module';

import { createAppConfigModule } from './config/config-module.factory';

import { IdModule } from './common/id';
import { StorageModule } from './common/storage/storage.module';

import { PrismaModule } from './database/prisma/prisma.module';

import { AuthModule } from './modules/auth/auth.module';
import { AttachmentModule } from './modules/attachment/attachment.module';
import { BlockModule } from './modules/block/block.module';
import { ContentModule } from './modules/content/content.module';
import { FolderModule } from './modules/folder/folder.module';
import { HealthModule } from './modules/health/health.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { OpenSearchModule } from './common/opensearch/opensearch.module';
import { SearchModule } from './modules/search/search.module';
import { KnowledgeAssistantModule } from './modules/knowledge-assistant/knowledge-assistant.module';
import { TagModule } from './modules/tag/tag.module';
import { UserModule } from './modules/user/user.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { NotificationModule } from './modules/notification/notification.module';
import { WorkspaceInterceptor } from './common/workspace/workspace.interceptor';
import { BillingModule } from './modules/billing/billing.module';
import { DeveloperModule } from './modules/developer/developer.module';
import {
  TraceMiddleware,
  TracingModule,
} from './common/telemetry/trace.middleware';

@Module({
  imports: [
    createAppConfigModule(),

    LoggerModule,
    TracingModule,

    PrismaModule,

    RedisModule,

    QueueModule,

    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            ttl: configService.get<number>('THROTTLER_TTL') || 60000,
            limit: configService.get<number>('THROTTLER_LIMIT') || 300,
          },
        ],
      }),
    }),

    HealthModule,

    MetricsModule,

    AuthModule,

    IdModule,

    SecurityModule,

    FolderModule,

    ContentModule,

    BlockModule,

    AttachmentModule,

    StorageModule,

    OpenSearchModule,

    SearchModule,
    KnowledgeAssistantModule,

    TagModule,

    UserModule,

    OrganizationModule,

    NotificationModule,
    BillingModule,
    DeveloperModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: WorkspaceInterceptor },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, TraceMiddleware).forRoutes('*');
  }
}
