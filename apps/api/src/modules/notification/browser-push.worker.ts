import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { generateRequestDetails } from 'web-push';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { pushEndpoint, webPushConfig } from './browser-push.service';

const MAX_ATTEMPTS = 6;
const MAX_AGE = 8 * 60 * 60_000;

@Injectable()
export class BrowserPushWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    if (webPushConfig(this.config)) this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.processNext()
        .then((processed) => this.schedule(processed ? 100 : 3_000))
        .catch(() => {
          this.logger.error('Browser push queue could not be processed');
          this.schedule(3_000);
        });
    }, delay);
  }

  async processNext(): Promise<boolean> {
    const vapidDetails = webPushConfig(this.config);
    if (!vapidDetails) return false;
    const [claim] = await this.prisma.$queryRaw<
      {
        notificationId: string;
        subscriptionId: string;
        attempts: number;
        createdAt: Date;
      }[]
    >`
      WITH candidate AS (
        SELECT "notificationId", "subscriptionId" FROM "BrowserPushDelivery"
        WHERE "availableAt" <= NOW()
        ORDER BY "availableAt", "notificationId", "subscriptionId"
        FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "BrowserPushDelivery" AS job SET
        "attempts" = job."attempts" + 1, "availableAt" = NOW() + INTERVAL '1 minute'
      FROM candidate WHERE job."notificationId" = candidate."notificationId"
        AND job."subscriptionId" = candidate."subscriptionId"
      RETURNING job."notificationId", job."subscriptionId", job."attempts", job."createdAt"
    `;
    if (!claim) return false;
    const where = {
      notificationId: claim.notificationId,
      subscriptionId: claim.subscriptionId,
      attempts: claim.attempts,
    };
    const delivery = await this.prisma.browserPushDelivery.findFirst({
      where,
      select: {
        subscription: {
          select: {
            id: true,
            userId: true,
            endpoint: true,
            publicKey: true,
            auth: true,
            session: {
              select: {
                revokedAt: true,
                expiresAt: true,
                user: { select: { deletedAt: true } },
              },
            },
          },
        },
        notification: {
          select: {
            userId: true,
            readAt: true,
            workspaceId: true,
            contentId: true,
          },
        },
      },
    });
    if (!delivery) return true;
    const { subscription, notification } = delivery;
    const now = Date.now();
    const active =
      !subscription.session.revokedAt &&
      subscription.session.expiresAt.getTime() > now &&
      !subscription.session.user.deletedAt;
    if (!active) {
      await this.prisma.browserPushSubscription.deleteMany({
        where: { id: subscription.id },
      });
      return true;
    }
    const canDeliver =
      notification.userId === subscription.userId &&
      !notification.readAt &&
      notification.workspaceId &&
      notification.contentId &&
      claim.attempts <= MAX_ATTEMPTS &&
      claim.createdAt.getTime() + MAX_AGE > now &&
      (await this.prisma.content.count({
        where: {
          id: notification.contentId,
          workspaceId: notification.workspaceId,
          deletedAt: null,
          workspace: {
            organization: {
              members: { some: { userId: subscription.userId } },
            },
          },
        },
      })) > 0;
    if (!canDeliver) {
      await this.prisma.browserPushDelivery.deleteMany({ where });
      return true;
    }

    let status = 0;
    try {
      const endpoint = pushEndpoint(subscription.endpoint);
      const topic = createHash('sha256')
        .update(claim.notificationId)
        .digest('base64url')
        .slice(0, 32);
      const { headers, body } = generateRequestDetails(
        {
          endpoint,
          keys: { p256dh: subscription.publicKey, auth: subscription.auth },
        },
        JSON.stringify({ topic }),
        { TTL: 900, topic, vapidDetails },
      );
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: Object.fromEntries(
          Object.entries(headers).map(([name, value]) => [name, String(value)]),
        ),
        body: new Uint8Array(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      status = response.status;
      await response.body?.cancel().catch(() => undefined);
    } catch {
      this.logger.warn('Browser push delivery could not reach its provider');
    }

    if (status === 404 || status === 410) {
      await this.prisma.browserPushSubscription.deleteMany({
        where: { id: subscription.id },
      });
    } else if (
      (status === 0 || status === 429 || status >= 500) &&
      claim.attempts < MAX_ATTEMPTS
    ) {
      await this.prisma.browserPushDelivery.updateMany({
        where,
        data: {
          availableAt: new Date(now + 20_000 * 2 ** (claim.attempts - 1)),
        },
      });
    } else {
      await this.prisma.browserPushDelivery.deleteMany({ where });
    }
    return true;
  }
}
