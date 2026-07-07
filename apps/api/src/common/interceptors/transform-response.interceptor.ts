import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

@Injectable()
export class TransformResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((response) => {
        const request = context.switchToHttp().getRequest();

        const baseResponse = {
          success: true,
          message: 'Request successful',
          timestamp: new Date().toISOString(),
          requestId: request.requestId,
        };

        if (
          response &&
          typeof response === 'object' &&
          'data' in response &&
          'meta' in response
        ) {
          return {
            ...baseResponse,
            data: response.data,
            meta: response.meta,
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
