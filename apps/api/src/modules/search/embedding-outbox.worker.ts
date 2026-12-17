import { randomUUID } from 'node:crypto';

import {
  Inject,
  HttpException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EmbeddingOutboxStatus } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
} from './embedding-provider.interface';

const BATCH_SIZE = 4;
const MAX_ATTEMPTS = 12;
const POLL_INTERVAL_MS = 1_000;
const LOCK_TIMEOUT_MINUTES = 5;
const MAX_BACKOFF_MS = 60 * 60 * 1_000;

interface ClaimedEmbeddingEvent {
  id: string;
  chunkId: string;
  userId: string;
  attempts: number;
}

@Injectable()
export class EmbeddingOutboxWorker implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopping = false;
  private polling = false;
  private activePoll: Promise<void> | undefined;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddingProvider: EmbeddingProvider,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit(): void {
    this.schedule(0);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.activePoll;
  }

  private schedule(delay = POLL_INTERVAL_MS): void {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      const poll = this.poll();
      this.activePoll = poll;
      void poll.finally(() => {
        if (this.activePoll === poll) this.activePoll = undefined;
      });
    }, delay);
  }

  private async poll(): Promise<void> {
    if (this.stopping || this.polling) return;
    this.polling = true;
    try {
      if (!this.embeddingProvider.isConfigured()) return;
      const events = await this.claimBatch();
      for (const event of events) {
        await this.processEvent(event);
      }
    } catch (error) {
      this.logger.error('Embedding outbox polling failed', { error });
    } finally {
      this.polling = false;
      this.schedule(
        this.embeddingProvider.isConfigured() ? POLL_INTERVAL_MS : 30_000,
      );
    }
  }

  private claimBatch(): Promise<ClaimedEmbeddingEvent[]> {
    return this.prisma.$queryRaw<ClaimedEmbeddingEvent[]>`
      WITH candidates AS (
        SELECT candidate."id" FROM "EmbeddingOutboxEvent" AS candidate
        WHERE candidate."provider" = ${this.embeddingProvider.providerName}
          AND candidate."model" = ${this.embeddingProvider.model}
          AND ((candidate."status" = 'PENDING' AND candidate."availableAt" <= NOW())
            OR (candidate."status" = 'PROCESSING' AND candidate."lockedAt" < NOW() - (${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute')))
        ORDER BY candidate."createdAt", candidate."id" LIMIT ${BATCH_SIZE}
        FOR UPDATE OF candidate SKIP LOCKED
      )
      UPDATE "EmbeddingOutboxEvent" AS event SET "status" = 'PROCESSING',
        "lockedAt" = NOW(), "attempts" = event."attempts" + 1, "updatedAt" = NOW()
      FROM candidates WHERE event."id" = candidates."id"
      RETURNING event."id", event."chunkId", event."userId", event."attempts"
    `;
  }

  private async processEvent(event: ClaimedEmbeddingEvent): Promise<void> {
    try {
      const chunk = await this.prisma.documentChunk.findFirst({
        where: {
          id: event.chunkId,
          attachment: { scanState: 'CLEAN' },
          content: {
            userId: event.userId,
            deletedAt: null,
            workspace: {
              OR: [
                { organization: { deletionRequestedAt: null } },
                { ownerUser: { deletedAt: null } },
              ],
            },
          },
        },
        select: {
          id: true,
          text: true,
          content: { select: { workspaceId: true } },
        },
      });

      if (!chunk) {
        await this.prisma.embeddingOutboxEvent.update({
          where: { id: event.id },
          data: {
            status: EmbeddingOutboxStatus.PROCESSED,
            processedAt: new Date(),
            lockedAt: null,
            lastError: null,
          },
        });
        return;
      }

      const [vector] = await this.embeddingProvider.embed([chunk.text], {
        workspaceId: chunk.content.workspaceId,
      });
      if (!vector || vector.length !== this.embeddingProvider.dimensions) {
        throw new Error('Embedding provider returned an incompatible vector.');
      }

      const vectorLiteral = '[' + vector.join(',') + ']';
      await this.prisma.$executeRaw`
        INSERT INTO "ChunkEmbedding" ("id", "chunkId", "userId", "provider", "model", "dimensions", "embedding", "createdAt", "updatedAt")
        VALUES (${randomUUID()}, ${chunk.id}, ${event.userId}, ${this.embeddingProvider.providerName}, ${this.embeddingProvider.model},
          ${this.embeddingProvider.dimensions}, ${vectorLiteral}::vector, NOW(), NOW())
        ON CONFLICT ("chunkId", "provider", "model") DO UPDATE SET
          "userId" = EXCLUDED."userId", "dimensions" = EXCLUDED."dimensions",
          "embedding" = EXCLUDED."embedding", "updatedAt" = NOW()
      `;

      await this.prisma.embeddingOutboxEvent.update({
        where: { id: event.id },
        data: {
          status: EmbeddingOutboxStatus.PROCESSED,
          processedAt: new Date(),
          lockedAt: null,
          lastError: null,
        },
      });
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 429) {
        const now = new Date();
        const nextDay = new Date(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() + 1,
          ),
        );
        await this.prisma.embeddingOutboxEvent.updateMany({
          where: {
            id: event.id,
            status: EmbeddingOutboxStatus.PROCESSING,
            attempts: event.attempts,
          },
          data: {
            status: EmbeddingOutboxStatus.PENDING,
            attempts: { decrement: 1 },
            availableAt: nextDay,
            lockedAt: null,
            lastError: 'Workspace AI budget reached',
          },
        });
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Unknown embedding error';
      const terminal = event.attempts >= MAX_ATTEMPTS;
      const backoff = Math.min(
        1_000 * 2 ** Math.max(event.attempts - 1, 0),
        MAX_BACKOFF_MS,
      );
      await this.prisma.embeddingOutboxEvent.update({
        where: { id: event.id },
        data: {
          status: terminal
            ? EmbeddingOutboxStatus.DEAD_LETTER
            : EmbeddingOutboxStatus.PENDING,
          availableAt: new Date(Date.now() + backoff),
          lockedAt: null,
          lastError: message.slice(0, 2_000),
        },
      });
      this.logger.error('Embedding outbox event failed', {
        eventId: event.id,
        chunkId: event.chunkId,
        userId: event.userId,
        attempts: event.attempts,
        terminal,
        error,
      });
    }
  }
}
