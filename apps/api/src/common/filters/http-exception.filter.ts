import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { currentTraceId } from '../telemetry/tracing';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const requestId = response.getHeader('X-Request-Id');
    if (status >= 500) {
      const route = request.route as { path?: string } | undefined;
      this.logger.error({
        status,
        method: request.method,
        route: route?.path,
        requestId,
        traceId: currentTraceId(),
      });
    }

    const exceptionResponse: string | object =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    let message: string | string[] = 'Internal server error';

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (isRecord(exceptionResponse)) {
      const candidate = exceptionResponse['message'];

      if (typeof candidate === 'string') {
        message = candidate;
      } else if (
        Array.isArray(candidate) &&
        candidate.every((item): item is string => typeof item === 'string')
      ) {
        message = candidate;
      }
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.path,
      requestId,
    });
  }
}
