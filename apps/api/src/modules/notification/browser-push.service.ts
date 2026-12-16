import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ECDH, randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';

// Chromium/Firefox endpoints are exact hosts. Apple allocates hosts under push.apple.com.
export function pushEndpoint(value: string): string {
  const endpoint = URL.parse(value);
  if (
    !endpoint ||
    endpoint.protocol !== 'https:' ||
    endpoint.port ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    endpoint.pathname === '/'
  ) {
    throw new BadRequestException('Invalid browser push endpoint.');
  }
  const host = endpoint.hostname;
  const approved =
    host === 'fcm.googleapis.com' ||
    host === 'updates.push.services.mozilla.com' ||
    host.endsWith('.push.apple.com');
  if (!approved)
    throw new BadRequestException('This browser push provider is unsupported.');
  return endpoint.href;
}

export function webPushConfig(config: ConfigService) {
  const publicKey = config.get<string>('WEB_PUSH_PUBLIC_KEY');
  const privateKey = config.get<string>('WEB_PUSH_PRIVATE_KEY');
  const subject = config.get<string>('WEB_PUSH_SUBJECT');
  return publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : null;
}

@Injectable()
export class BrowserPushService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async status(userId: string, sessionId: string) {
    const publicKey = webPushConfig(this.config)?.publicKey ?? null;
    const enabled =
      (await this.prisma.browserPushSubscription.count({
        where: { userId, sessionId },
      })) > 0;
    return { publicKey, enabled };
  }

  async subscribe(
    userId: string,
    sessionId: string,
    input: { endpoint: string; publicKey: string; auth: string },
  ) {
    if (!webPushConfig(this.config))
      throw new ServiceUnavailableException('Browser push is unavailable.');
    const endpoint = pushEndpoint(input.endpoint);
    const publicKey = Buffer.from(input.publicKey, 'base64url');
    const auth = Buffer.from(input.auth, 'base64url');
    try {
      if (publicKey.length !== 65 || publicKey[0] !== 4 || auth.length !== 16)
        throw new Error();
      ECDH.convertKey(publicKey, 'prime256v1');
    } catch {
      throw new BadRequestException('Invalid browser push keys.');
    }

    await this.prisma.$transaction(async (tx) => {
      const [active] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "AuthSession"
        WHERE "id" = ${sessionId} AND "userId" = ${userId}
          AND "revokedAt" IS NULL AND "expiresAt" > NOW()
        FOR UPDATE
      `;
      if (!active) throw new UnauthorizedException();
      const existing = await tx.browserPushSubscription.findUnique({
        where: { sessionId_endpoint: { sessionId, endpoint } },
        select: { id: true },
      });
      if (
        !existing &&
        (await tx.browserPushSubscription.count({ where: { sessionId } })) >= 5
      ) {
        throw new ConflictException(
          'Disable the existing browser subscriptions before registering again.',
        );
      }
      const keys = {
        publicKey: publicKey.toString('base64url'),
        auth: auth.toString('base64url'),
      };
      await tx.browserPushSubscription.upsert({
        where: { sessionId_endpoint: { sessionId, endpoint } },
        create: { id: randomUUID(), sessionId, userId, endpoint, ...keys },
        update: keys,
      });
    });
    return { enabled: true };
  }

  async unsubscribe(userId: string, sessionId: string) {
    await this.prisma.browserPushSubscription.deleteMany({
      where: { userId, sessionId },
    });
    return { enabled: false };
  }
}
