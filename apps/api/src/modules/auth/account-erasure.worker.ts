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
      // Serialize the final empty check with writes referencing the workspace.
      await tx.$queryRaw`
        SELECT "id" FROM "Workspace" WHERE "ownerUserId" = ${userId}
          AND "organizationId" IS NULL ORDER BY "id" FOR UPDATE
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
        await this.requeue(tx, userId);
        return;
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
        await this.requeue(tx, userId);
        return;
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
        await this.requeue(tx, userId);
        return;
      }

      await tx.workspace.deleteMany({ where: workspace });
      await tx.accountErasure.delete({ where: { userId } });
    });
    return true;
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

  private async requeue(tx: Prisma.TransactionClient, userId: string) {
    await tx.accountErasure.update({
      where: { userId },
      data: { availableAt: new Date() },
    });
  }
}
