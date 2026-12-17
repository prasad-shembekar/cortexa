import {
  Global,
  Injectable,
  Module,
  type NestMiddleware,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { TraceService } from './tracing';

@Injectable()
export class TraceMiddleware implements NestMiddleware {
  constructor(private readonly traces: TraceService) {}

  use(request: Request, response: Response, next: NextFunction) {
    if (['/health/live', '/health/ready', '/metrics'].includes(request.path))
      return next();
    const span = this.traces.start(request.get('traceparent'), 2);
    const finish = (aborted: boolean) => {
      const route = request.route as { path?: string } | undefined;
      const path = route?.path ?? 'unmatched';
      span.finish(
        `${request.method} ${path}`,
        aborted || response.statusCode >= 500,
        {
          'http.route': path,
          'http.response.status_code': String(response.statusCode),
        },
      );
    };
    response.once('finish', () => finish(false));
    response.once('close', () => {
      if (!response.writableFinished) finish(true);
    });
    return span.run(next);
  }
}

@Global()
@Module({
  providers: [TraceService, TraceMiddleware],
  exports: [TraceService, TraceMiddleware],
})
export class TracingModule {}
