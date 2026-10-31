import type { RedisOptions } from 'ioredis';

export function parseRedisUrl(url: string): RedisOptions {
  const parsed = new URL(url);
  return {
    host: parsed.hostname || undefined,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db:
      parsed.pathname && parsed.pathname.length > 1
        ? Number(parsed.pathname.slice(1))
        : undefined,
  };
}
