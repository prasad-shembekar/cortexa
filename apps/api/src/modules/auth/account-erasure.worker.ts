import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma, SearchOutboxEntityType } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from '../attachment/managed-object';

const BATCH_SIZE = 100;

@Injectable()
export class AccountErasureWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    this.schedule(0);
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
          this.logger.error('Account erasure queue could not be processed');
          this.schedule(3_000);
        });
    }, delay);
  }

  async processNext(): Promise<boolean> {
    const account = await this.processAccount();
    const organization = await this.processOrganization();
    return account || organization;
  }

  private async processAccount(): Promise<boolean> {
    const [job] = await this.prisma.$queryRaw<
      { userId: string; availableAt: Date }[]
    >`
      WITH candidate AS (
        SELECT "userId" FROM "AccountErasure"
        WHERE "availableAt" <= NOW() ORDER BY "availableAt", "userId"
        FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "AccountErasure" AS job
      SET "availableAt" = NOW() + INTERVAL '2 minutes'
      FROM candidate WHERE job."userId" = candidate."userId"
      RETURNING job."userId", job."availableAt"
    `;
    if (!job) return false;
    const { userId } = job;

    await this.prisma.$transaction(async (tx) => {
      const [lease] = await tx.$queryRaw<{ userId: string }[]>`
        SELECT "userId" FROM "AccountErasure"
        WHERE "userId" = ${userId} AND "availableAt" = ${job.availableAt}
        FOR UPDATE
      `;
      if (!lease) return;

      const workspace = { ownerUserId: userId, organizationId: null };
      const remaining = await this.purgeBatch(tx, workspace, userId);
      if (remaining) {
        await tx.accountErasure.update({
          where: { userId },
          data: { availableAt: new Date() },
        });
      } else {
        await tx.accountErasure.delete({ where: { userId } });
      }
    });
    return true;
  }

  private async processOrganization(): Promise<boolean> {
    const [job] = await this.prisma.$queryRaw<
      { organizationId: string; requestedById: string; availableAt: Date }[]
    >`
      WITH candidate AS (
        SELECT "organizationId" FROM "OrganizationErasure"
        WHERE "availableAt" <= NOW() ORDER BY "availableAt", "organizationId"
        FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "OrganizationErasure" AS job
      SET "availableAt" = NOW() + INTERVAL '2 minutes'
      FROM candidate WHERE job."organizationId" = candidate."organizationId"
      RETURNING job."organizationId", job."requestedById", job."availableAt"
    `;
    if (!job) return false;
    const { organizationId, requestedById } = job;
    await this.prisma.$transaction(async (tx) => {
      const [lease] = await tx.$queryRaw<{ organizationId: string }[]>`
        SELECT "organizationId" FROM "OrganizationErasure"
        WHERE "organizationId" = ${organizationId} AND "availableAt" = ${job.availableAt}
        FOR UPDATE
      `;
      if (!lease) return;
      const remaining = await this.purgeBatch(
        tx,
        { ownerUserId: null, organizationId },
        requestedById,
      );
      if (remaining) {
        await tx.organizationErasure.update({
          where: { organizationId },
          data: { availableAt: new Date() },
        });
      } else {
        await tx.organization.delete({ where: { id: organizationId } });
        await tx.organizationErasure.delete({ where: { organizationId } });
      }
    });
    return true;
  }

  private async purgeBatch(
    tx: Prisma.TransactionClient,
    workspace: { ownerUserId: string | null; organizationId: string | null },
    userId: string,
  ): Promise<boolean> {
    // Serialize the final empty check with writes referencing these workspaces.
    await tx.$queryRaw`
        SELECT "id" FROM "Workspace"
        WHERE "ownerUserId" IS NOT DISTINCT FROM ${workspace.ownerUserId}::text
          AND "organizationId" IS NOT DISTINCT FROM ${workspace.organizationId}::text
        ORDER BY "id" FOR UPDATE
      `;
    const attachments = await tx.attachment.findMany({
      where: { content: { workspace } },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });
    if (attachments.length) {
      const ids = attachments.map(({ id }) => id);
      const managed = attachments.filter(isManagedObject);
      if (managed.length) {
        await tx.managedObjectDeletion.createMany({
          data: managed.map(({ path }) => ({ key: path })),
          skipDuplicates: true,
        });
      }
      await this.deleteFromSearch(tx, userId, 'ATTACHMENT', ids);
      await tx.attachment.deleteMany({ where: { id: { in: ids } } });
      return true;
    }

    const retainedFiles = await tx.contentVersionFile.findMany({
      where: { version: { content: { workspace } } },
      orderBy: [{ versionId: 'asc' }, { attachmentId: 'asc' }],
      take: BATCH_SIZE,
      select: { versionId: true, attachmentId: true, storageKey: true },
    });
    if (retainedFiles.length) {
      await tx.managedObjectDeletion.createMany({
        data: retainedFiles.map(({ storageKey }) => ({ key: storageKey })),
        skipDuplicates: true,
      });
      await tx.contentVersionFile.deleteMany({
        where: {
          OR: retainedFiles.map(({ versionId, attachmentId }) => ({
            versionId,
            attachmentId,
          })),
        },
      });
      return true;
    }

    const contents = await tx.content.findMany({
      where: { workspace },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
      select: { id: true },
    });
    if (contents.length) {
      const ids = contents.map(({ id }) => id);
      await this.deleteFromSearch(tx, userId, 'CONTENT', ids);
      await tx.content.deleteMany({ where: { id: { in: ids } } });
      return true;
    }

    const folders = await tx.folder.findMany({
      where: { workspace },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
      select: { id: true },
    });
    if (folders.length) {
      const ids = folders.map(({ id }) => id);
      await this.deleteFromSearch(tx, userId, 'FOLDER', ids);
      await tx.folder.deleteMany({ where: { id: { in: ids } } });
      return true;
    }

    await tx.workspace.deleteMany({ where: workspace });
    return false;
  }

  private async deleteFromSearch(
    tx: Prisma.TransactionClient,
    userId: string,
    entityType: SearchOutboxEntityType,
    ids: string[],
  ): Promise<void> {
    await tx.searchOutboxEvent.createMany({
      data: ids.map((entityId) => ({
        userId,
        entityType,
        entityId,
        operation: 'DELETE',
      })),
    });
  }
}
