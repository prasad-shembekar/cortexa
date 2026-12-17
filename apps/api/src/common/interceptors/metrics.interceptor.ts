import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';

import { MetricsService } from '../../modules/metrics/metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const method: string = request.method;

    const route = request.route as { path?: string } | undefined;
    const path: string = route?.path || 'unmatched';

    const start = process.hrtime.bigint();

    if (path !== '/metrics') {
      response.once('finish', () => {
        const duration = Number(process.hrtime.bigint() - start) / 1e9;

        const status = response.statusCode.toString();

        this.metricsService.httpRequestsTotal
          .labels(method, path, status)
          .observe(1);

        this.metricsService.httpRequestDurationSeconds
          .labels(method, path, status)
          .observe(duration);
      });
    }
    return next.handle();
  }
}
