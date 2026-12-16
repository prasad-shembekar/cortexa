import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class MemoryRetentionWorker implements OnModuleInit, OnModuleDestroy {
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
      this.active = this.prune().then(
        (count) => this.schedule(count >= 500 ? 1000 : 60 * 60_000),
        () => {
          this.logger.warn('Assistant memory retention cleanup will retry');
          this.schedule(60_000);
        },
      );
    }, delay);
  }

  prune() {
    return this.prisma.$executeRaw`
      WITH expired AS (
        SELECT "id" FROM "AssistantMemory" WHERE "expiresAt" <= NOW()
        ORDER BY "expiresAt", "id" FOR UPDATE SKIP LOCKED LIMIT 500
      )
      DELETE FROM "AssistantMemory" memory USING expired WHERE memory."id" = expired."id"
    `;
  }
}
