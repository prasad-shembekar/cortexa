import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { LoggerModule } from './common/logger/logger.module';
import { SecurityModule } from './common/security';

import authConfiguration from './config/auth.config';
import configuration from './config/database.config';
import { envValidationSchema } from './config/env.validation';

import { IdModule } from './common/id';
import { StorageModule } from './common/storage/storage.module';

import { PrismaModule } from './database/prisma/prisma.module';

import { AuthModule } from './modules/auth/auth.module';
import { AttachmentModule } from './modules/attachment/attachment.module';
import { BlockModule } from './modules/block/block.module';
import { ContentModule } from './modules/content/content.module';
import { FolderModule } from './modules/folder/folder.module';
import { HealthModule } from './modules/health/health.module';
import { OpenSearchModule } from './common/opensearch/opensearch.module';
import { SearchModule } from './modules/search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      envFilePath: '../../.env',
      validationSchema: envValidationSchema,
      load: [configuration, authConfiguration],
    }),

    LoggerModule,

    PrismaModule,

    HealthModule,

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
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
