import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request } from 'express';
import { Observable, map } from 'rxjs';

interface RequestWithId extends Request {
  requestId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class TransformResponseInterceptor implements NestInterceptor<
  unknown,
  unknown
> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithId>();

    return next.handle().pipe(
      map((response: unknown): Record<string, unknown> => {
        const baseResponse: Record<string, unknown> = {
          success: true,
          message: 'Request successful',
          timestamp: new Date().toISOString(),
          requestId: request.requestId,
        };

        if (isRecord(response) && 'data' in response && 'meta' in response) {
          return {
            ...baseResponse,
            data: response['data'],
            meta: response['meta'],
          };
        }

        return {
          ...baseResponse,
          data: response,
        };
      }),
    );
  }
}
