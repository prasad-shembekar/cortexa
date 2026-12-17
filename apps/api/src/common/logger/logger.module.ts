import { Global, Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { LoggerService } from './logger.service';
import { randomUUID } from 'node:crypto';

@Global()
@Module({
  imports: [
    PinoLoggerModule.forRoot({
      pinoHttp: {
        genReqId: (_request, response) => {
          const existing = response.getHeader('X-Request-Id');
          const id = typeof existing === 'string' ? existing : randomUUID();
          response.setHeader('X-Request-Id', id);
          return id;
        },
        level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
        transport:
          process.env.NODE_ENV !== 'production'
            ? {
                target: 'pino-pretty',
                options: {
                  colorize: true,
                  singleLine: true,
                  translateTime: 'SYS:HH:MM:ss.l',
                },
              }
            : undefined,
        autoLogging: {
          ignore: (req) =>
            req.url === '/health/live' ||
            req.url === '/health/ready' ||
            req.url === '/metrics',
        },
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-api-key"]',
            'req.headers["stripe-signature"]',
            'req.url',
            'req.query',
            'res.headers["set-cookie"]',
          ],
          censor: '[REDACTED]',
        },
        customProps: () => ({ context: 'HTTP' }),
      },
    }),
  ],
  providers: [LoggerService],
  exports: [PinoLoggerModule, LoggerService],
})
export class LoggerModule {}
