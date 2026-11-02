import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import { DocumentProcessingOutboxStatus } from '@prisma/client';

import { QUEUE } from '../../common/queue/queue.constants';
import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';

const BATCH_SIZE = 25;
const MAX_ATTEMPTS = 12;
const POLL_INTERVAL_MS = 1_000;
const LOCK_TIMEOUT_MINUTES = 5;
const MAX_BACKOFF_MS = 60 * 60 * 1_000;

interface ClaimedProcessingEvent {
  id: string;
  attachmentId: string;
  userId: string;
  attempts: number;
}

/**
 * Relays committed PostgreSQL ingestion intents to BullMQ.
 *
 * The database event is the durable source of truth. Redis availability must
 * never determine whether an uploaded object and its attachment record survive.
 */
@Injectable()
export class DocumentProcessingOutboxDispatcher
  implements OnModuleInit, OnModuleDestroy
{
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isStopping = false;
  private isPolling = false;
  private activePoll: Promise<void> | undefined;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(`BullQueue_${QUEUE.ATTACHMENT_PROCESSING}`)
    private readonly queue: Queue,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit(): void {
    this.scheduleNextPoll(0);
  }

  async onModuleDestroy(): Promise<void> {
    this.isStopping = true;
    if (this.timer) clearTimeout(this.timer);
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
      // Drain already leased work before graceful shutdown.
      for (const event of events) {
        await this.dispatch(event);
      }
    } catch (error) {
      this.logger.error('Document processing outbox polling failed', {
        error,
      });
    } finally {
      this.isPolling = false;
      this.scheduleNextPoll();
    }
  }

  private async claimBatch(): Promise<ClaimedProcessingEvent[]> {
    return this.prisma.$transaction(
      (transaction) =>
        transaction.$queryRaw<ClaimedProcessingEvent[]>`
          WITH candidates AS (
            SELECT candidate."id"
            FROM "DocumentProcessingOutboxEvent" AS candidate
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
            ORDER BY candidate."createdAt" ASC, candidate."id" ASC
            FOR UPDATE OF candidate SKIP LOCKED
            LIMIT ${BATCH_SIZE}
          )
          UPDATE "DocumentProcessingOutboxEvent" AS event
          SET
            "status" = 'PROCESSING',
            "lockedAt" = NOW(),
            "attempts" = event."attempts" + 1,
            "updatedAt" = NOW()
          FROM candidates
          WHERE event."id" = candidates."id"
          RETURNING
            event."id",
            event."attachmentId",
            event."userId",
            event."attempts"
        `,
    );
  }

  private async dispatch(event: ClaimedProcessingEvent): Promise<void> {
    try {
      await this.queue.add(
        'extract-document',
        {
          attachmentId: event.attachmentId,
          userId: event.userId,
        },
        {
          // BullMQ deduplicates a relay retry while the original job exists.
          jobId: `${event.attachmentId}-${event.id}`,
          attempts: 5,
          backoff: { type: 'exponential', delay: 2_000 },
          removeOnComplete: { age: 86_400, count: 1_000 },
          removeOnFail: { age: 604_800 },
        },
      );

      await this.prisma.documentProcessingOutboxEvent.updateMany({
        where: {
          id: event.id,
          status: DocumentProcessingOutboxStatus.PROCESSING,
        },
        data: {
          status: DocumentProcessingOutboxStatus.DISPATCHED,
          dispatchedAt: new Date(),
          lockedAt: null,
          lastError: null,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown document dispatch error';
      const terminal = event.attempts >= MAX_ATTEMPTS;
      const backoff = Math.min(
        1_000 * 2 ** Math.max(event.attempts - 1, 0),
        MAX_BACKOFF_MS,
      );

      await this.prisma.documentProcessingOutboxEvent.updateMany({
        where: {
          id: event.id,
          status: DocumentProcessingOutboxStatus.PROCESSING,
        },
        data: {
          status: terminal
            ? DocumentProcessingOutboxStatus.DEAD_LETTER
            : DocumentProcessingOutboxStatus.PENDING,
          availableAt: new Date(Date.now() + backoff),
          lockedAt: null,
          lastError: message.slice(0, 2_000),
        },
      });

      this.logger.error('Document processing event dispatch failed', {
        eventId: event.id,
        attachmentId: event.attachmentId,
        attempts: event.attempts,
        terminal,
        error,
      });
    }
  }
}
