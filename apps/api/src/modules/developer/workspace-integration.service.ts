import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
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
import {
  integrationTarget,
  type IntegrationProvider,
} from './integration-source';

const INTEGRATION_FIELDS = {
  id: true,
  workspaceId: true,
  provider: true,
  label: true,
  target: true,
  status: true,
  createdAt: true,
  lastSyncAt: true,
  lastFailureAt: true,
  lastError: true,
  successfulSyncs: true,
  failedSyncs: true,
  content: { select: { id: true, title: true } },
} as const;
const MAX_CONNECTIONS = 20;

@Injectable()
export class WorkspaceIntegrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async list(userId: string, organizationId: string) {
    await requireDeveloperAdmin(this.prisma, userId, organizationId);
    const connections = await this.prisma.workspaceIntegration.findMany({
      where: {
        workspace: {
          organizationId,
          organization: {
            deletionRequestedAt: null,
            members: { some: { userId, role: { in: ['OWNER', 'ADMIN'] } } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: INTEGRATION_FIELDS,
    });
    return { configured: Boolean(this.key()), connections };
  }

  connect(
    userId: string,
    organizationId: string,
    input: {
      workspaceId: string;
      provider: IntegrationProvider;
      label: string;
      target: string;
      token: string;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const target = integrationTarget(input.provider, input.target);
      if (!target)
        throw new BadRequestException(
          'Enter a repository owner/name or a Notion page ID.',
        );
      const workspaceId = input.workspaceId;
      if (
        !(await tx.workspace.count({
          where: { id: workspaceId, organizationId },
        }))
      ) {
        throw new NotFoundException('Workspace not found.');
      }
      const identity = { workspaceId, provider: input.provider, target };
      const existing = await tx.workspaceIntegration.findUnique({
        where: { workspaceId_provider_target: identity },
        select: { id: true, status: true },
      });
      if (existing && existing.status !== 'DISCONNECTED')
        throw new ConflictException(
          'A connection already exists for this source.',
        );
      const count = await tx.workspaceIntegration.count({
        where: { workspaceId, status: { not: 'DISCONNECTED' } },
      });
      if (count >= MAX_CONNECTIONS)
        throw new ConflictException(
          'This workspace has reached its connection limit.',
        );
      const id = existing?.id ?? randomUUID();
      const data = {
        label: input.label,
        createdById: userId,
        encryptedToken: this.encrypt(id, input.token),
        status: 'QUEUED' as const,
        lease: null,
        leaseExpiresAt: null,
        lastError: null,
        consecutiveFailures: 0,
        availableAt: new Date(),
      };
      const connected = await tx.workspaceIntegration.upsert({
        where: { workspaceId_provider_target: identity },
        create: { id, ...identity, ...data },
        update: data,
        select: INTEGRATION_FIELDS,
      });
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_INTEGRATION',
        resourceId: id,
        action: 'INTEGRATION_CONNECTED',
      });
      return connected;
    });
  }

  sync(userId: string, organizationId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const changed = await tx.workspaceIntegration.updateMany({
        where: {
          id,
          workspace: { organizationId },
          status: { in: ['HEALTHY', 'DEGRADED'] },
          encryptedToken: { not: null },
        },
        data: {
          status: 'QUEUED',
          availableAt: new Date(),
          consecutiveFailures: 0,
        },
      });
      if (!changed.count)
        throw new ConflictException(
          'This connection is already syncing or unavailable.',
        );
      return { queued: true };
    });
  }

  replaceCredentials(
    userId: string,
    organizationId: string,
    id: string,
    token: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const changed = await tx.workspaceIntegration.updateMany({
        where: {
          id,
          workspace: { organizationId },
          status: { not: 'DISCONNECTED' },
        },
        data: {
          createdById: userId,
          encryptedToken: this.encrypt(id, token),
          status: 'QUEUED',
          availableAt: new Date(),
          lease: null,
          leaseExpiresAt: null,
          lastError: null,
          consecutiveFailures: 0,
        },
      });
      if (!changed.count)
        throw new NotFoundException('Active connection not found.');
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_INTEGRATION',
        resourceId: id,
        action: 'INTEGRATION_CREDENTIAL_REPLACED',
      });
      return { queued: true };
    });
  }

  disconnect(userId: string, organizationId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeveloperAdmin(tx, userId, organizationId);
      const changed = await tx.workspaceIntegration.updateMany({
        where: {
          id,
          workspace: { organizationId },
          status: { not: 'DISCONNECTED' },
        },
        data: {
          status: 'DISCONNECTED',
          encryptedToken: null,
          lease: null,
          leaseExpiresAt: null,
          lastError: null,
        },
      });
      if (!changed.count)
        throw new NotFoundException('Active connection not found.');
      await recordDeveloperAudit(tx, {
        actorId: userId,
        organizationId,
        resourceType: 'WORKSPACE_INTEGRATION',
        resourceId: id,
        action: 'INTEGRATION_DISCONNECTED',
      });
      return { disconnected: true };
    });
  }

  private key() {
    return integrationCredentialKey(
      this.config.get<string>('INTEGRATION_CREDENTIAL_KEY'),
    );
  }

  private encrypt(id: string, token: string) {
    const key = this.key();
    if (!key)
      throw new ServiceUnavailableException(
        'Integration credential storage is unavailable.',
      );
    if (!/^[a-zA-Z\d_.-]{16,1024}$/u.test(token))
      throw new BadRequestException('Enter a valid provider token.');
    return sealIntegrationCredentials(key, `integration:${id}`, token);
  }
}
