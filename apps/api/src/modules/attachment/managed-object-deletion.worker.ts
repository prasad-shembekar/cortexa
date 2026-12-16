import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';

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
          this.logger.error(
            'Managed object deletion queue could not be processed',
          );
          this.schedule(3_000);
        });
    }, delay);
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
