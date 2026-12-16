import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from './managed-object';

interface Claim {
  key: string;
  attempts: number;
}

@Injectable()
export class ManagedObjectDeletionWorker
  implements OnModuleInit, OnModuleDestroy
{
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
    private readonly logger: LoggerService,
    @Optional() private readonly config?: ConfigService,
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
        .then((processed) => processed || this.scheduleExpiredQuarantine())
        .then((processed) => this.schedule(processed ? 100 : 3_000))
        .catch(() => {
          this.logger.error(
            'Managed object deletion queue could not be processed',
          );
          this.schedule(3_000);
        });
    }, delay);
  }

  async scheduleExpiredQuarantine(now = new Date()): Promise<boolean> {
    const days =
      this.config?.get<number>('QUARANTINED_ATTACHMENT_RETENTION_DAYS') ?? 30;
    if (days === 0) return false;
    const cutoff = new Date(now.getTime() - days * 86_400_000);
    return this.prisma.$transaction(async (tx) => {
      const [job] = await tx.$queryRaw<{ id: string }[]>`
        SELECT attachment."id" FROM "Attachment" attachment
        WHERE attachment."scanState" = 'QUARANTINED'
          AND attachment."quarantineCleanupAt" IS NULL
          AND attachment."quarantinedAt" < ${cutoff}
          AND NOT EXISTS (
            SELECT 1 FROM "ContentVersionFile" retained
            WHERE retained."storageKey" = attachment."path"
              AND retained."quarantinedAt" IS NULL
          )
        ORDER BY attachment."quarantinedAt", attachment."id"
        FOR UPDATE OF attachment SKIP LOCKED LIMIT 1
      `;
      if (!job) return false;
      const attachment = await tx.attachment.findUniqueOrThrow({
        where: { id: job.id },
        include: { content: { select: { workspaceId: true } } },
      });
      if (isManagedObject(attachment)) {
        await tx.contentVersionFile.deleteMany({
          where: {
            attachmentId: attachment.id,
            storageKey: attachment.path,
            quarantinedAt: { not: null },
          },
        });
        const retained = await tx.contentVersionFile.count({
          where: { storageKey: attachment.path },
        });
        if (retained) return false;
        const reservation =
          attachment.size > 0
            ? {
                quotaWorkspaceId: attachment.content.workspaceId,
                reservedBytes: attachment.size,
              }
            : {};
        await tx.managedObjectDeletion.upsert({
          where: { key: attachment.path },
          create: { key: attachment.path, ...reservation },
          update: reservation,
        });
      }
      await tx.attachmentVisualPreview.deleteMany({
        where: { attachmentId: job.id },
      });
      await tx.documentChunk.deleteMany({ where: { attachmentId: job.id } });
      await tx.attachment.update({
        where: { id: job.id },
        data: { quarantineCleanupAt: now },
      });
      return true;
    });
  }

  async processNext(): Promise<boolean> {
    const [claim] = await this.prisma.$queryRaw<Claim[]>`
      WITH candidate AS (
        SELECT "key" FROM "ManagedObjectDeletion"
        WHERE "availableAt" <= NOW()
        ORDER BY "availableAt", "key"
        FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "ManagedObjectDeletion" AS job
      SET "attempts" = job."attempts" + 1,
          "availableAt" = NOW() + INTERVAL '2 minutes'
      FROM candidate WHERE job."key" = candidate."key"
      RETURNING job."key", job."attempts"
    `;
    if (!claim) return false;

    try {
      await this.storage.delete(claim.key, AbortSignal.timeout(30_000));
    } catch {
      const delay = Math.min(60 * 60, 15 * 2 ** Math.min(claim.attempts, 8));
      await this.prisma.managedObjectDeletion.updateMany({
        where: claim,
        data: { availableAt: new Date(Date.now() + delay * 1_000) },
      });
      this.logger.warn('Managed object deletion failed and will be retried', {
        attempts: claim.attempts,
      });
      return true;
    }
    await this.prisma.managedObjectDeletion.deleteMany({ where: claim });
    return true;
  }
}
