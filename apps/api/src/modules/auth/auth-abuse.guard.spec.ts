import {
  ExecutionContext,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';

import { RedisService } from '../../common/redis/redis.module';
import { AuthAbuseGuard, AuthAbuseLimit } from './auth-abuse.guard';

function recoveryHandler() {}
AuthAbuseLimit('mail')(recoveryHandler);

function context(email: string) {
  const setHeader = jest.fn();
  const request = { ip: '192.0.2.7', socket: {}, body: { email } };
  return {
    setHeader,
    http: {
      getHandler: () => recoveryHandler,
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ setHeader }),
      }),
    } as unknown as ExecutionContext,
  };
}

describe('distributed authentication abuse limits', () => {
  const redis = { status: 'ready', eval: jest.fn() };
  const createGuard = () =>
    new AuthAbuseGuard(
      new Reflector(),
      new ConfigService({
        auth: { accessTokenSecret: 'test-only-signing-key' },
      }),
      redis as unknown as RedisService,
    );

  beforeEach(() => {
    redis.status = 'ready';
    redis.eval.mockReset();
  });

  it('uses identical hashed shared buckets for equivalent identifiers across instances', async () => {
    redis.eval.mockResolvedValue(0);
    await expect(
      createGuard().canActivate(context(' Test@Example.test ').http),
    ).resolves.toBe(true);
    await expect(
      createGuard().canActivate(context('test@example.test').http),
    ).resolves.toBe(true);
    const calls = redis.eval.mock.calls as [
      string,
      number,
      ...Array<string | number>,
    ][];
    expect(calls[0]).toEqual(calls[1]);
    const [script, count, ...arguments_] = calls[0];
    expect(script).toContain('EXPIRE');
    expect(count).toBe(3);
    expect(arguments_.slice(0, 3)).toEqual([
      expect.stringMatching(/^\{cortexa-auth\}:mail:ip:[a-f0-9]{64}$/),
      expect.stringMatching(/^\{cortexa-auth\}:mail:subject:[a-f0-9]{64}$/),
      expect.stringMatching(/^\{cortexa-auth\}:mail:pair:[a-f0-9]{64}$/),
    ]);
    expect(arguments_.slice(3)).toEqual([900, 20, 8, 6]);
  });

  it('returns a generic 429 and the shared counter expiry', async () => {
    redis.eval.mockResolvedValue(37);
    const { http, setHeader } = context('person@example.test');
    await expect(createGuard().canActivate(http)).rejects.toBeInstanceOf(
      HttpException,
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', 37);
  });

  it('closes protected routes when Redis is unavailable', async () => {
    redis.status = 'reconnecting';
    await expect(
      createGuard().canActivate(context('person@example.test').http),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(redis.eval).not.toHaveBeenCalled();
  });
});
