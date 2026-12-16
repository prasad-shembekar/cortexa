import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module';

import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor';
import { MetricsInterceptor } from './common/interceptors/metrics.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

import { MetricsService } from './modules/metrics/metrics.service';
import { DeveloperModule } from './modules/developer/developer.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  const logger = app.get(Logger);
  app.useLogger(logger);
  app.flushLogs();

  const configService = app.get(ConfigService);
  const proxyHops = configService.get<number>('TRUST_PROXY_HOPS', 0);
  if (proxyHops > 0) app.set('trust proxy', proxyHops);

  // Security
  app.use(helmet());

  // CORS
  const corsOrigins = configService
    .get<string>('CORS_ORIGINS')
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean) || ['http://localhost:3000'];

  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Workspace-Id',
      'X-API-Key',
    ],
    credentials: true,
  });

  // API versioning
  app.enableVersioning({
    type: VersioningType.URI,
  });

  // Global interceptors
  const metricsService = app.get(MetricsService);
  app.useGlobalInterceptors(
    new MetricsInterceptor(metricsService),
    new TransformResponseInterceptor(),
  );

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Swagger
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Cortexa API')
    .setDescription('Backend APIs for Cortexa')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      'workspaceApiKey',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);

  SwaggerModule.setup('api', app, document);
  const developerDocument = SwaggerModule.createDocument(
    app,
    {
      ...swaggerConfig,
      info: { ...swaggerConfig.info, title: 'Cortexa Developer API' },
    },
    { include: [DeveloperModule] },
  );
  SwaggerModule.setup('developer-api', app, developerDocument, {
    yamlDocumentUrl: '/developer-api-yaml',
  });

  // Port
  const port = configService.get<number>('app.port') || 3001;

  // Graceful shutdown
  app.enableShutdownHooks();

  await app.listen(port);

  logger.log(`Server running on http://localhost:${port}`);
  logger.log(`Swagger docs at http://localhost:${port}/api`);
}

void bootstrap();
