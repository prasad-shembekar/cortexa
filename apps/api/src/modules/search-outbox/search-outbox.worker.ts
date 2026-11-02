import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  SearchOutboxEntityType,
  SearchOutboxOperation,
  SearchOutboxStatus,
} from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SearchIndexService } from '../search/search-index.service';

const BATCH_SIZE = 25;
const MAX_ATTEMPTS = 12;
const POLL_INTERVAL_MS = 1_000;
const LOCK_TIMEOUT_MINUTES = 5;
const MAX_BACKOFF_MS = 60 * 60 * 1_000;

interface ClaimedSearchOutboxEvent {
  id: string;
  entityType: SearchOutboxEntityType;
  entityId: string;
  userId: string;
  operation: SearchOutboxOperation;
  attempts: number;
}

@Injectable()
export class SearchOutboxWorker implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isStopping = false;
  private isPolling = false;
  private activePoll: Promise<void> | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly searchIndex: SearchIndexService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit(): void {
    this.scheduleNextPoll(0);
  }

  async onModuleDestroy(): Promise<void> {
    this.isStopping = true;
    if (this.timer) clearTimeout(this.timer);
    // Let the current event finish so its OpenSearch write and outbox state
    // transition cannot be interrupted halfway through graceful shutdown.
    await this.activePoll;
  }

  private scheduleNextPoll(delay = POLL_INTERVAL_MS): void {
    if (this.isStopping) return;
    this.timer = setTimeout(() => {
      const poll = this.poll();
      this.activePoll = poll;
      void poll.finally(() => {
        if (this.activePoll === poll) this.activePoll = undefined;
      });
    }, delay);
  }

  private async poll(): Promise<void> {
    if (this.isStopping || this.isPolling) return;
    this.isPolling = true;

    try {
      const events = await this.claimBatch();
      // A claimed batch is already leased; drain it before shutdown so
      // unprocessed rows are not stranded until lease expiry.
      for (const event of events) {
        await this.processEvent(event);
      }
    } catch (error) {
      this.logger.error('Search outbox polling failed', { error });
    } finally {
      this.isPolling = false;
      this.scheduleNextPoll();
    }
  }

  private async claimBatch(): Promise<ClaimedSearchOutboxEvent[]> {
    return this.prisma.$transaction(
      (transaction) =>
        transaction.$queryRaw<ClaimedSearchOutboxEvent[]>`
        WITH candidates AS (
          SELECT candidate."id"
          FROM "SearchOutboxEvent" AS candidate
          WHERE (
            (
              candidate."status" = 'PENDING'
              AND candidate."availableAt" <= NOW()
            ) OR (
              candidate."status" = 'PROCESSING'
              AND candidate."lockedAt" < NOW() - (
                ${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute'
              )
            )
          )
          AND NOT EXISTS (
            SELECT 1
            FROM "SearchOutboxEvent" AS earlier
            WHERE earlier."entityType" = candidate."entityType"
              AND earlier."entityId" = candidate."entityId"
              AND (
                earlier."createdAt" < candidate."createdAt"
                OR (
                  earlier."createdAt" = candidate."createdAt"
                  AND earlier."id" < candidate."id"
                )
              )
              AND (
                earlier."status" = 'PROCESSING'
                OR (
                  earlier."status" = 'PENDING'
                  AND earlier."availableAt" <= NOW()
                )
              )
          )
          ORDER BY candidate."createdAt" ASC, candidate."id" ASC
          FOR UPDATE OF candidate SKIP LOCKED
          LIMIT ${BATCH_SIZE}
        )
        UPDATE "SearchOutboxEvent" AS event
        SET
          "status" = 'PROCESSING',
          "lockedAt" = NOW(),
          "attempts" = event."attempts" + 1,
          "updatedAt" = NOW()
        FROM candidates
        WHERE event."id" = candidates."id"
        RETURNING
          event."id",
          event."entityType",
          event."entityId",
          event."userId",
          event."operation",
          event."attempts"
      `,
    );
  }

  private async processEvent(event: ClaimedSearchOutboxEvent): Promise<void> {
    try {
      await this.synchronize(event);
      await this.prisma.searchOutboxEvent.update({
        where: { id: event.id },
        data: {
          status: SearchOutboxStatus.PROCESSED,
          processedAt: new Date(),
          lockedAt: null,
          lastError: null,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown indexing error';
      const terminal = event.attempts >= MAX_ATTEMPTS;
      const backoff = Math.min(
        1_000 * 2 ** Math.max(event.attempts - 1, 0),
        MAX_BACKOFF_MS,
      );

      await this.prisma.searchOutboxEvent.update({
        where: { id: event.id },
        data: {
          status: terminal
            ? SearchOutboxStatus.DEAD_LETTER
            : SearchOutboxStatus.PENDING,
          availableAt: new Date(Date.now() + backoff),
          lockedAt: null,
          lastError: message.slice(0, 2_000),
        },
      });

      this.logger.error('Search outbox event processing failed', {
        eventId: event.id,
        entityType: event.entityType,
        entityId: event.entityId,
        attempts: event.attempts,
        terminal,
        error,
      });
    }
  }

  private async synchronize(event: ClaimedSearchOutboxEvent): Promise<void> {
    // Always project the latest database state. This makes retries and
    // delayed events safe when an entity is restored before delivery.
    switch (event.entityType) {
      case SearchOutboxEntityType.CONTENT: {
        const content = await this.prisma.content.findFirst({
          where: { id: event.entityId, userId: event.userId, deletedAt: null },
        });
        if (content) {
          await this.searchIndex.indexContent(content);
          await this.synchronizeContentAttachments(
            event.entityId,
            event.userId,
          );
        } else {
          await this.deleteContentAndAttachments(event.entityId, event.userId);
        }
        return;
      }
      case SearchOutboxEntityType.FOLDER: {
        const folder = await this.prisma.folder.findFirst({
          where: { id: event.entityId, userId: event.userId, deletedAt: null },
        });
        if (folder) await this.searchIndex.indexFolder(folder);
        else await this.searchIndex.deleteFolder(event.entityId);
        return;
      }
      case SearchOutboxEntityType.ATTACHMENT: {
        const attachment = await this.prisma.attachment.findFirst({
          where: {
            id: event.entityId,
            content: { userId: event.userId, deletedAt: null },
          },
        });
        if (attachment) await this.searchIndex.indexAttachment(attachment);
        else await this.searchIndex.deleteAttachment(event.entityId);
        return;
      }
    }
  }

  private async synchronizeContentAttachments(
    contentId: string,
    userId: string,
  ): Promise<void> {
    const attachments = await this.prisma.attachment.findMany({
      where: {
        contentId,
        content: { userId, deletedAt: null },
      },
    });

    for (const attachment of attachments) {
      await this.searchIndex.indexAttachment(attachment);
    }
  }

  private async deleteContentAndAttachments(
    contentId: string,
    userId: string,
  ): Promise<void> {
    const attachments = await this.prisma.attachment.findMany({
      where: { contentId, content: { userId } },
      select: { id: true },
    });

    for (const attachment of attachments) {
      await this.searchIndex.deleteAttachment(attachment.id);
    }

    await this.searchIndex.deleteContent(contentId);
  }
}
