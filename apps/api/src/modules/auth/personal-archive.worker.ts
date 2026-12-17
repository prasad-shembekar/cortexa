import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockArchiveOwner } from './archive-authorization';
import {
  ArchiveSizeError,
  PersonalArchiveBuilder,
} from './personal-archive-builder';

const MAX_ATTEMPTS = 3;

@Injectable()
export class PersonalArchiveWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private readonly stop = new AbortController();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
    private readonly builder: PersonalArchiveBuilder,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stop.abort();
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    if (this.stop.signal.aborted) return;
    this.timer = setTimeout(() => {
      this.active = this.processNext()
        .then((processed) => this.schedule(processed ? 100 : 3_000))
        .catch(() => {
          this.logger.error('Personal archive queue could not be processed');
          this.schedule(3_000);
        });
    }, delay);
  }

  async processNext(): Promise<boolean> {
    const lease = randomUUID();
    const [job] = await this.prisma.$queryRaw<
      {
        id: string;
        userId: string;
        organizationId: string | null;
        attempts: number;
      }[]
    >`
      WITH candidate AS (
        SELECT "id" FROM "PersonalArchive"
        WHERE "availableAt" <= NOW() AND "objectKey" IS NULL AND "failedAt" IS NULL
        ORDER BY "availableAt", "id" FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE "PersonalArchive" AS job SET
        "attempts" = job."attempts" + 1,
        "availableAt" = NOW() + INTERVAL '30 minutes',
        "lease" = ${lease}
      FROM candidate WHERE job."id" = candidate."id"
      RETURNING job."id", job."userId", job."organizationId", job."attempts"
    `;
    if (!job) return false;
    const where = { id: job.id, lease };
    const signal = AbortSignal.any([
      AbortSignal.timeout(20 * 60_000),
      this.stop.signal,
    ]);
    const key = `${job.organizationId ? 'organization-archives' : 'personal-archives'}/${lease}.tar.gz`;
    let directory: string | undefined;

    try {
      if (job.attempts > MAX_ATTEMPTS) {
        await this.prisma.personalArchive.updateMany({
          where,
          data: { failedAt: new Date(), lease: null },
        });
        return true;
      }
      directory = await mkdtemp(join(tmpdir(), 'cortexa-archive-'));
      const { archive, length } = await this.builder.build(
        job.userId,
        directory,
        signal,
        job.organizationId ?? undefined,
      );
      await this.prisma.managedObjectDeletion.create({
        data: { key, availableAt: new Date(Date.now() + 30 * 60_000) },
      });
      const file = createReadStream(archive, { signal });
      try {
        await this.storage.uploadStream(
          key,
          file,
          length,
          'application/gzip',
          signal,
        );
      } finally {
        file.destroy();
      }
      await this.prisma.$transaction(async (tx) => {
        await lockArchiveOwner(tx, job.userId, job.organizationId);
        const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);
        const updated = await tx.personalArchive.updateMany({
          where,
          data: { objectKey: key, expiresAt, lease: null },
        });
        if (updated.count) {
          const reservation = await tx.managedObjectDeletion.updateMany({
            where: { key, attempts: 0, availableAt: { gt: new Date() } },
            data: { availableAt: expiresAt },
          });
          if (!reservation.count)
            throw new Error('Archive cleanup reservation expired.');
        }
      });
    } catch (error) {
      const terminal =
        error instanceof ArchiveSizeError || job.attempts >= MAX_ATTEMPTS;
      await this.prisma.personalArchive.updateMany({
        where,
        data: {
          availableAt: new Date(Date.now() + 60_000 * job.attempts),
          failedAt: terminal ? new Date() : null,
          lease: null,
        },
      });
      this.logger.warn('Archive generation could not finish', {
        terminal,
      });
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true });
    }
    return true;
  }
}
