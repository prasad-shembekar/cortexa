import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

export function assertAuthOrigin(
  request: Request,
  config: ConfigService,
): void {
  const origin = request.headers.origin;
  const origins = (
    config.get<string>('CORS_ORIGINS') ?? 'http://localhost:3000'
  )
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (!origin || !origins.includes(origin)) {
    throw new UnauthorizedException('Invalid request origin');
  }
}
