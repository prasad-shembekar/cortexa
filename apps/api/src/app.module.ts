import { ConfigModule } from '@nestjs/config';
import { envValidationSchema } from './config/env.validation';
import { PrismaModule } from './database/prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { ContentModule } from './modules/content/content.module';
import configuration from './config/database.config';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggerModule } from './common/logger/logger.module';
import { AuthModule } from './modules/auth/auth.module';
import { IdModule } from './common/id';
import { SecurityModule } from './common/security';
import authConfiguration from './config/auth.config';
import { FolderModule } from './modules/folder/folder.module';
import { BlockModule } from './modules/block/block.module';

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
    ContentModule,
    AuthModule,
    IdModule,
    SecurityModule,
    FolderModule,
    BlockModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
