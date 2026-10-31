import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

type LogMeta = Record<string, unknown>;

@Injectable()
export class LoggerService {
  constructor(private readonly logger: PinoLogger) {}

  log(message: string, meta?: LogMeta): void {
    this.write('info', message, meta);
  }

  info(message: string, meta?: LogMeta): void {
    this.write('info', message, meta);
  }

  warn(message: string, meta?: LogMeta): void {
    this.write('warn', message, meta);
  }

  error(message: string, meta?: LogMeta): void {
    this.write('error', message, meta);
  }

  debug(message: string, meta?: LogMeta): void {
    this.write('debug', message, meta);
  }

  private write(
    level: 'info' | 'warn' | 'error' | 'debug',
    message: string,
    meta?: LogMeta,
  ): void {
    if (meta && Object.keys(meta).length > 0) {
      this.logger[level]({ ...meta }, message);
    } else {
      this.logger[level](message);
    }
  }
}
