import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WorkspaceActivityKind } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  lockDeveloperAdmin,
  recordDeveloperAudit,
  requireDeveloperAdmin,
} from './developer-authorization';
import {
  integrationCredentialKey,
  sealIntegrationCredentials,
} from './integration-credentials';
import { publicHttpsUrl } from './public-https';

export const WEBHOOK_EVENT_KINDS = [
  'CONTENT_CREATED',
  'CONTENT_EDITED',
  'CONTENT_TRASHED',
  'CONTENT_RESTORED',
  'ATTACHMENT_ADDED',
  'ATTACHMENT_REMOVED',
  'COMMENT_ADDED',
] as const satisfies readonly WorkspaceActivityKind[];

const ENDPOINT_FIELDS = {
  id: true,
  workspaceId: true,
  label: true,
  host: true,
  eventKinds: true,
  createdAt: true,
  revokedAt: true,
  lastDeliveredAt: true,
  lastFailureAt: true,
} as const;
const MAX_ACTIVE_ENDPOINTS = 10;

@Injectable()
export class WorkspaceWebhookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async list(userId: string, organizationId: string) {
    await requireDeveloperAdmin(this.prisma, userId, organizationId);
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        workspace: {
          organizationId,
          organization: {
            deletionRequestedAt: null,
            members: { some: { userId, role: { in: ['OWNER', 'ADMIN'] } } },
          },
        },
      },
      orderBy: [
        { revokedAt: { sort: 'asc', nulls: 'first' } },
        { createdAt: 'desc' },
      ],
      take: 100,
      select: ENDPOINT_FIELDS,
    });
    return { endpoints, configured: Boolean(this.key()) };
  }

  create(
    userId: string,
    organizationId: string,
    input: {
      workspaceId: string;
      label: string;
      url: string;
      eventKinds: WorkspaceActivityKind[];
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const key = this.key();
      if (!key)
        throw new ServiceUnavailableException(
          'Webhook signing storage is unavailable.',
        );
      let url: URL;
      try {
        url = publicHttpsUrl(input.url);
      } catch {
        throw new BadRequestException(
          'Enter a public HTTPS webhook destination.',
        );
      }
      const allowed = await tx.workspace.count({
        where: { id: input.workspaceId, organizationId },
      });
      if (!allowed) throw new NotFoundException('Workspace not found.');
      const count = await tx.webhookEndpoint.count({
        where: { workspaceId: input.workspaceId, revokedAt: null },
      });
      if (count >= MAX_ACTIVE_ENDPOINTS)
        throw new ConflictException(
          'This workspace has reached its webhook limit.',
        );
      const id = randomUUID();
      const secret = randomBytes(32).toString('base64url');
      const endpoint = await tx.webhookEndpoint.create({
        data: {
          id,
          label: input.label,
          workspaceId: input.workspaceId,
          eventKinds: input.eventKinds,
          host: url.hostname,
          encryptedConfig: sealIntegrationCredentials(
            key,
            `webhook:${id}`,
            JSON.stringify({ url: url.href, secret }),
          ),
        },
        select: ENDPOINT_FIELDS,
      });
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_WEBHOOK',
        resourceId: id,
        action: 'WEBHOOK_CREATED',
      });
      return { endpoint, secret };
    });
  }

  async deliveries(userId: string, organizationId: string, endpointId: string) {
    await requireDeveloperAdmin(this.prisma, userId, organizationId);
    return this.prisma.webhookDelivery.findMany({
      where: {
        endpointId,
        endpoint: {
          workspace: {
            organizationId,
            organization: {
              deletionRequestedAt: null,
              members: { some: { userId, role: { in: ['OWNER', 'ADMIN'] } } },
            },
          },
        },
      },
      select: {
        id: true,
        status: true,
        attempts: true,
        statusCode: true,
        createdAt: true,
        completedAt: true,
        event: { select: { kind: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 25,
    });
  }

  replay(
    userId: string,
    organizationId: string,
    endpointId: string,
    id: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const changed = await tx.webhookDelivery.updateMany({
        where: {
          id,
          endpointId,
          status: 'FAILED',
          endpoint: { revokedAt: null, workspace: { organizationId } },
        },
        data: {
          status: 'PENDING',
          availableAt: new Date(),
          attempts: 0,
          statusCode: null,
          lockedAt: null,
          completedAt: null,
        },
      });
      if (!changed.count)
        throw new NotFoundException('Failed webhook delivery not found.');
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_WEBHOOK',
        resourceId: endpointId,
        action: 'WEBHOOK_REPLAYED',
        metadata: { deliveryId: id },
      });
      return { queued: true };
    });
  }

  revoke(userId: string, organizationId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const changed = await tx.webhookEndpoint.updateMany({
        where: { id, workspace: { organizationId }, revokedAt: null },
        data: { revokedAt: new Date(), encryptedConfig: null },
      });
      if (!changed.count)
        throw new NotFoundException('Active webhook endpoint not found.');
      await tx.webhookDelivery.updateMany({
        where: { endpointId: id, status: { in: ['PENDING', 'SENDING'] } },
        data: { status: 'CANCELLED', lockedAt: null, completedAt: new Date() },
      });
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_WEBHOOK',
        resourceId: id,
        action: 'WEBHOOK_REVOKED',
      });
      return { revoked: true };
    });
  }

  private key() {
    return integrationCredentialKey(
      this.config.get<string>('INTEGRATION_CREDENTIAL_KEY'),
    );
  }
}
