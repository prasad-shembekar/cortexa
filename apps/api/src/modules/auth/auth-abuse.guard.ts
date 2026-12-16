import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { createHmac } from 'node:crypto';
import type { Request, Response } from 'express';

import { RedisService } from '../../common/redis/redis.module';

type Policy = 'login' | 'registration' | 'mail' | 'confirmation';
export const AuthAbuseLimit = Reflector.createDecorator<Policy>();

const WINDOW = {
  login: { seconds: 300, ip: 30, subject: 60, pair: 12, field: 'email' },
  registration: { seconds: 900, ip: 15, subject: 8, pair: 6, field: 'email' },
  mail: { seconds: 900, ip: 20, subject: 8, pair: 6, field: 'email' },
  confirmation: { seconds: 300, ip: 25, subject: 12, pair: 8, field: 'token' },
} as const;

const LIMIT = `
  local retry = 0
  for index, key in ipairs(KEYS) do
    local count = redis.call("INCR", key)
    if count == 1 then redis.call("EXPIRE", key, ARGV[1]) end
    if count > tonumber(ARGV[index + 1]) then
      retry = math.max(retry, 1, redis.call("TTL", key))
    end
  end
  return retry
`;

@Injectable()
export class AuthAbuseGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.get(AuthAbuseLimit, context.getHandler());
    if (!policy) return true;
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const limits = WINDOW[policy];
    const body: unknown = request.body;
    const value =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>)[limits.field]
        : undefined;
    const subject =
      typeof value === 'string' && value.length <= 254
        ? value.trim().toLowerCase()
        : '';
    const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const secret = this.config.getOrThrow<string>('auth.accessTokenSecret');
    const key = (kind: string, data: string) =>
      '{cortexa-auth}:' +
      policy +
      ':' +
      kind +
      ':' +
      createHmac('sha256', secret).update(data).digest('hex');

    const keys = [key('ip', ip)];
    const budgets: number[] = [limits.ip];
    if (subject) {
      keys.push(key('subject', subject), key('pair', ip + '\0' + subject));
      budgets.push(limits.subject, limits.pair);
    }

    const retry = await this.check(keys, limits.seconds, budgets);
    if (retry > 0) {
      response.setHeader('Retry-After', Math.ceil(retry));
      throw new HttpException('Too many attempts. Try again later.', 429);
    }
    return true;
  }

  private async check(
    keys: string[],
    seconds: number,
    budgets: number[],
  ): Promise<number> {
    if (this.redis.status !== 'ready') {
      throw new ServiceUnavailableException(
        'Authentication is temporarily unavailable.',
      );
    }
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        this.redis.eval(LIMIT, keys.length, ...keys, seconds, ...budgets),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(reject, 1500);
        }),
      ]);
      if (typeof result !== 'number')
        throw new Error('Invalid authentication limit result.');
      return result;
    } catch {
      throw new ServiceUnavailableException(
        'Authentication is temporarily unavailable.',
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
