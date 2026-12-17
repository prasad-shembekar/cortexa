import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, WorkspaceApiScope } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';
import {
  billingPrices,
  organizationPlan,
} from '../billing/billing-entitlements';
import { lockActiveOrganization } from '../organization/organization-erasure.service';
import {
  createWorkspaceApiSecret,
  parseWorkspaceApiSecret,
  verifyWorkspaceApiDigest,
} from './workspace-api-secret';

const KEY_FIELDS = {
  id: true,
  workspaceId: true,
  label: true,
  scopes: true,
  createdAt: true,
  expiresAt: true,
  revokedAt: true,
  lastUsedAt: true,
  requests: true,
} as const;
const KEY_BUDGET = { FREE: 500, PRO: 5000, TEAM: 25_000 } as const;
const KEY_LIMIT = 20;

type KeyRecord = Prisma.WorkspaceApiKeyGetPayload<{
  select: typeof KEY_FIELDS;
}>;

export interface DeveloperIdentity {
  keyId: string;
  userId: string;
  workspaceId: string;
  organizationId: string;
}

function present({ requests, ...record }: KeyRecord) {
  return { ...record, requests: Number(requests) };
}

@Injectable()
export class WorkspaceApiKeyService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  async list(userId: string, organizationId: string) {
    await this.requireAdmin(this.prisma, userId, organizationId);
    const keys = await this.prisma.workspaceApiKey.findMany({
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
      select: KEY_FIELDS,
    });
    return keys.map(present);
  }

  create(
    userId: string,
    organizationId: string,
    input: {
      workspaceId: string;
      label: string;
      scopes: WorkspaceApiScope[];
      lifetimeDays: number;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, organizationId);
      await this.requireAdmin(tx, userId, organizationId);
      const workspace = await tx.workspace.count({
        where: { id: input.workspaceId, organizationId },
      });
      if (!workspace) throw new NotFoundException('Workspace not found.');
      const now = new Date();
      const active = await tx.workspaceApiKey.count({
        where: {
          workspaceId: input.workspaceId,
          expiresAt: { gt: now },
          revokedAt: null,
        },
      });
      if (active >= KEY_LIMIT)
        throw new ConflictException(
          'This workspace has reached its active key limit.',
        );
      const secret = createWorkspaceApiSecret();
      const key = await tx.workspaceApiKey.create({
        data: {
          id: secret.id,
          digest: secret.digest,
          createdById: userId,
          workspaceId: input.workspaceId,
          label: input.label,
          scopes: input.scopes,
          expiresAt: new Date(now.getTime() + input.lifetimeDays * 86_400_000),
        },
        select: KEY_FIELDS,
      });
      await this.audit(tx, userId, organizationId, key.id, 'API_KEY_CREATED');
      return { ...present(key), secret: secret.value };
    });
  }

  rotate(userId: string, organizationId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, organizationId);
      await this.requireAdmin(tx, userId, organizationId);
      const now = new Date();
      const existing = await tx.workspaceApiKey.findFirst({
        where: {
          id,
          workspace: { organizationId },
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: KEY_FIELDS,
      });
      if (!existing) throw new NotFoundException('Active API key not found.');
      const revoked = await tx.workspaceApiKey.updateMany({
        where: { id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (!revoked.count)
        throw new ConflictException('The key was already revoked.');
      const secret = createWorkspaceApiSecret();
      const replacement = await tx.workspaceApiKey.create({
        data: {
          id: secret.id,
          digest: secret.digest,
          label: existing.label,
          createdById: userId,
          workspaceId: existing.workspaceId,
          scopes: existing.scopes,
          expiresAt: existing.expiresAt,
        },
        select: KEY_FIELDS,
      });
      await this.audit(tx, userId, organizationId, id, 'API_KEY_ROTATED', {
        replacementId: replacement.id,
      });
      return { ...present(replacement), secret: secret.value };
    });
  }

  revoke(userId: string, organizationId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, organizationId);
      await this.requireAdmin(tx, userId, organizationId);
      const key = await tx.workspaceApiKey.findFirst({
        where: { id, workspace: { organizationId } },
        select: { id: true, revokedAt: true },
      });
      if (!key) throw new NotFoundException('API key not found.');
      if (!key.revokedAt) {
        await tx.workspaceApiKey.update({
          where: { id },
          data: { revokedAt: new Date() },
        });
        await this.audit(tx, userId, organizationId, id, 'API_KEY_REVOKED');
      }
      return { revoked: true };
    });
  }

  async authenticate(
    raw: unknown,
    required: WorkspaceApiScope,
  ): Promise<DeveloperIdentity> {
    const candidate = parseWorkspaceApiSecret(raw);
    if (!candidate)
      throw new UnauthorizedException('Invalid workspace API key.');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "WorkspaceApiKey" WHERE "id" = ${candidate.id} FOR UPDATE`;
      const now = new Date();
      const key = await tx.workspaceApiKey.findFirst({
        where: {
          id: candidate.id,
          revokedAt: null,
          expiresAt: { gt: now },
          createdBy: { deletedAt: null },
          workspace: { organization: { deletionRequestedAt: null } },
        },
        select: {
          digest: true,
          scopes: true,
          workspaceId: true,
          createdById: true,
          workspace: { select: { organizationId: true } },
        },
      });
      if (
        !key?.workspace.organizationId ||
        !verifyWorkspaceApiDigest(candidate.digest, key.digest)
      ) {
        throw new UnauthorizedException('Invalid workspace API key.');
      }
      const organizationId = key.workspace.organizationId;
      const administrativeCreator = await tx.organizationMember.count({
        where: {
          userId: key.createdById,
          organizationId,
          role: { in: ['OWNER', 'ADMIN'] },
        },
      });
      if (!administrativeCreator)
        throw new UnauthorizedException('Invalid workspace API key.');
      if (!key.scopes.includes(required))
        throw new ForbiddenException(
          'This workspace API key lacks the required scope.',
        );
      const day = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );
      const plan = await organizationPlan(
        tx,
        organizationId,
        billingPrices(this.config),
      );
      const usage = await tx.workspaceApiKeyDailyUsage.findUnique({
        where: { keyId_day: { keyId: candidate.id, day } },
        select: { requests: true },
      });
      if ((usage?.requests ?? 0) >= KEY_BUDGET[plan]) {
        throw new HttpException(
          'This API key has reached its daily request limit.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await tx.workspaceApiKeyDailyUsage.upsert({
        where: { keyId_day: { keyId: candidate.id, day } },
        create: { keyId: candidate.id, day, requests: 1 },
        update: { requests: { increment: 1 } },
      });
      await tx.workspaceApiKey.update({
        where: { id: candidate.id },
        data: { lastUsedAt: now, requests: { increment: 1 } },
      });
      return {
        keyId: candidate.id,
        userId: key.createdById,
        workspaceId: key.workspaceId,
        organizationId,
      };
    });
  }

  private async requireAdmin(
    tx: Prisma.TransactionClient,
    userId: string,
    organizationId: string,
  ) {
    const seat = await tx.organizationMember.findFirst({
      where: {
        userId,
        organizationId,
        user: { deletedAt: null },
        organization: { deletionRequestedAt: null },
      },
      select: { role: true },
    });
    if (!seat) throw new NotFoundException('Organization not found.');
    if (seat.role !== 'OWNER' && seat.role !== 'ADMIN')
      throw new ForbiddenException(
        'Only organization administrators can manage API keys.',
      );
  }

  private audit(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    keyId: string,
    action: string,
    metadata?: Prisma.InputJsonValue,
  ) {
    return tx.auditLog.create({
      data: {
        id: randomUUID(),
        actorId,
        organizationId,
        action,
        resourceType: 'WORKSPACE_API_KEY',
        resourceId: keyId,
        metadata,
      },
    });
  }
}
