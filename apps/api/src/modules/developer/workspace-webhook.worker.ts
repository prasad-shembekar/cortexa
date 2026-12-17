import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  integrationCredentialKey,
  openIntegrationCredentials,
} from './integration-credentials';
import { postPublicHttps } from './public-https';
import { webhookSignature } from './webhook-signature';

const MAX_DELIVERY_ATTEMPTS = 8;

@Injectable()
export class WorkspaceWebhookWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    if (this.config.get<string>('INTEGRATION_CREDENTIAL_KEY')) this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.processNext().then(
        (processed) => this.schedule(processed ? 100 : 3000),
        () => {
          this.logger.warn(
            'Webhook delivery queue unavailable; worker will retry',
          );
          this.schedule(5000);
        },
      );
    }, delay);
  }

  async processNext(send = postPublicHttps) {
    const key = integrationCredentialKey(
      this.config.get<string>('INTEGRATION_CREDENTIAL_KEY'),
    );
    if (!key) return false;
    const [claim] = await this.prisma.$queryRaw<
      { id: string; attempts: number }[]
    >`
      WITH candidate AS (
        SELECT delivery."id" FROM "WebhookDelivery" delivery
        JOIN "WebhookEndpoint" endpoint ON endpoint."id" = delivery."endpointId"
        JOIN "Workspace" workspace ON workspace."id" = endpoint."workspaceId"
        JOIN "Organization" organization ON organization."id" = workspace."organizationId"
        WHERE endpoint."revokedAt" IS NULL AND endpoint."encryptedConfig" IS NOT NULL AND organization."deletionRequestedAt" IS NULL
          AND ((delivery."status" = 'PENDING' AND delivery."availableAt" <= NOW()) OR
               (delivery."status" = 'SENDING' AND delivery."lockedAt" < NOW() - INTERVAL '30 seconds'))
        ORDER BY delivery."availableAt", delivery."id" LIMIT 1 FOR UPDATE OF delivery SKIP LOCKED
      ) UPDATE "WebhookDelivery" delivery SET "status" = 'SENDING', "lockedAt" = NOW(), "attempts" = delivery."attempts" + 1
      FROM candidate WHERE delivery."id" = candidate."id" RETURNING delivery."id", delivery."attempts"
    `;
    if (!claim) return false;
    const active = {
      ...claim,
      status: 'SENDING' as const,
      endpoint: {
        revokedAt: null,
        workspace: { organization: { deletionRequestedAt: null } },
      },
    };
    const delivery = await this.prisma.webhookDelivery.findFirst({
      where: active,
      select: {
        id: true,
        endpoint: { select: { id: true, encryptedConfig: true } },
        event: {
          select: {
            id: true,
            kind: true,
            workspaceId: true,
            contentId: true,
            createdAt: true,
          },
        },
      },
    });
    if (!delivery?.endpoint.encryptedConfig) return true;
    let statusCode: number | null = null;
    let deliveryFailed = false;
    try {
      if (claim.attempts <= MAX_DELIVERY_ATTEMPTS) {
        const data: unknown = JSON.parse(
          openIntegrationCredentials(
            key,
            `webhook:${delivery.endpoint.id}`,
            delivery.endpoint.encryptedConfig,
            integrationCredentialKey(
              this.config.get<string>('INTEGRATION_PREVIOUS_CREDENTIAL_KEY'),
            ),
          ),
        );
        if (
          !data ||
          typeof data !== 'object' ||
          !('url' in data) ||
          !('secret' in data) ||
          typeof data.url !== 'string' ||
          typeof data.secret !== 'string'
        ) {
          throw new Error('Webhook credentials are invalid.');
        }
        const { event } = delivery;
        const body = JSON.stringify({
          id: event.id,
          type: event.kind,
          workspaceId: event.workspaceId,
          contentId: event.contentId,
          occurredAt: event.createdAt.toISOString(),
        });
        statusCode = await send(
          data.url,
          body,
          webhookSignature(data.secret, delivery.id, body),
        );
      }
    } catch {
      deliveryFailed = true;
    }
    const delivered =
      statusCode !== null && statusCode >= 200 && statusCode < 300;
    const retry =
      !delivered &&
      claim.attempts < MAX_DELIVERY_ATTEMPTS &&
      (deliveryFailed ||
        statusCode === 408 ||
        statusCode === 429 ||
        (statusCode ?? 0) >= 500);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const [endpoint] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "WebhookEndpoint"
        WHERE "id" = ${delivery.endpoint.id} AND "revokedAt" IS NULL FOR UPDATE
      `;
      if (!endpoint) return;
      const changed = await tx.webhookDelivery.updateMany({
        where: active,
        data: {
          status: delivered ? 'DELIVERED' : retry ? 'PENDING' : 'FAILED',
          statusCode,
          lockedAt: null,
          completedAt: retry ? null : now,
          ...(retry
            ? {
                availableAt: new Date(
                  now.getTime() + Math.min(3600, 5 ** claim.attempts) * 1000,
                ),
              }
            : {}),
        },
      });
      if (changed.count) {
        await tx.webhookEndpoint.updateMany({
          where: { id: delivery.endpoint.id, revokedAt: null },
          data: delivered ? { lastDeliveredAt: now } : { lastFailureAt: now },
        });
      }
    });
    return true;
  }
}
