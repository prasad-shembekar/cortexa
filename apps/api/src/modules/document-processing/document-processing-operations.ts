import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import {
  DocumentProcessingOutboxStatus,
  PrismaClient,
} from '@prisma/client';

const BATCH_SIZE = 1_000;
const DISPATCHED_RETENTION_DAYS = 30;
const REPLAY_AUDIT_RETENTION_DAYS = 365;

function readOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function requiredOption(name: string, maxLength: number): string {
  const value = readOption(name)?.trim();
  if (!value || value.length > maxLength) {
    throw new Error(
      `A non-empty --${name} (max ${maxLength} characters) is required`,
    );
  }
  return value;
}

async function replayDeadLetter(prisma: PrismaClient): Promise<void> {
  const eventId = requiredOption('event-id', 200);
  const actor = requiredOption('actor', 200);
  const reason = requiredOption('reason', 1_000);

  await prisma.$transaction(async (transaction) => {
    const event = await transaction.documentProcessingOutboxEvent.findUnique({
      where: { id: eventId },
      select: { status: true, attempts: true, attachmentId: true, userId: true },
    });

    if (
      !event ||
      event.status !== DocumentProcessingOutboxStatus.DEAD_LETTER
    ) {
      throw new Error('Event does not exist or is not in DEAD_LETTER state');
    }

    const attachment = await transaction.attachment.findUnique({
      where: { id: event.attachmentId },
      select: { id: true },
    });
    if (!attachment) {
      throw new Error('The source attachment no longer exists');
    }

    const result = await transaction.documentProcessingOutboxEvent.updateMany({
      where: {
        id: eventId,
        status: DocumentProcessingOutboxStatus.DEAD_LETTER,
      },
      data: {
        status: DocumentProcessingOutboxStatus.REPLAYED,
        updatedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      throw new Error('Event state changed; no replay was performed');
    }

    await transaction.documentProcessingOutboxReplayAudit.create({
      data: {
        id: randomUUID(),
        eventId,
        actor,
        reason,
        previousAttempts: event.attempts,
      },
    });

    await transaction.documentProcessingOutboxEvent.create({
      data: {
        attachmentId: event.attachmentId,
        userId: event.userId,
      },
    });

    await transaction.attachment.update({
      where: { id: event.attachmentId },
      data: {
        processingStatus: 'PENDING',
        processingError: null,
        processedAt: null,
      },
    });
  });

  process.stdout.write(`Requeued one document processing event: ${eventId}\n`);
  process.stdout.write('Replay audit metadata was persisted.\n');
}

async function pruneProcessed(prisma: PrismaClient): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    const [events, audits] = await Promise.all([
      prisma.documentProcessingOutboxEvent.count({
        where: {
          status: {
            in: [
              DocumentProcessingOutboxStatus.DISPATCHED,
              DocumentProcessingOutboxStatus.REPLAYED,
            ],
          },
          dispatchedAt: {
            lt: new Date(Date.now() - DISPATCHED_RETENTION_DAYS * 86_400_000),
          },
        },
      }),
      prisma.documentProcessingOutboxReplayAudit.count({
        where: {
          createdAt: {
            lt: new Date(Date.now() - REPLAY_AUDIT_RETENTION_DAYS * 86_400_000),
          },
        },
      }),
    ]);
    process.stdout.write(
      `Dry run: ${events} dispatched events and ${audits} replay audit records are eligible for retention cleanup.\n`,
    );
    return;
  }

  let eventsDeleted = 0;
  let auditsDeleted = 0;

  while (true) {
    const deleted = await prisma.$executeRaw`
      WITH candidates AS (
        SELECT "id"
        FROM "DocumentProcessingOutboxEvent"
        WHERE "status" IN ('DISPATCHED', 'REPLAYED')
          AND "dispatchedAt" < NOW() - (${DISPATCHED_RETENTION_DAYS} * INTERVAL '1 day')
        ORDER BY "dispatchedAt" ASC
        LIMIT ${BATCH_SIZE}
      )
      DELETE FROM "DocumentProcessingOutboxEvent" AS event
      USING candidates
      WHERE event."id" = candidates."id"
    `;
    eventsDeleted += Number(deleted);
    if (Number(deleted) < BATCH_SIZE) break;
  }

  while (true) {
    const deleted = await prisma.$executeRaw`
      WITH candidates AS (
        SELECT "id"
        FROM "DocumentProcessingOutboxReplayAudit"
        WHERE "createdAt" < NOW() - (${REPLAY_AUDIT_RETENTION_DAYS} * INTERVAL '1 day')
        ORDER BY "createdAt" ASC
        LIMIT ${BATCH_SIZE}
      )
      DELETE FROM "DocumentProcessingOutboxReplayAudit" AS audit
      USING candidates
      WHERE audit."id" = candidates."id"
    `;
    auditsDeleted += Number(deleted);
    if (Number(deleted) < BATCH_SIZE) break;
  }

  process.stdout.write(
    `Retention cleanup complete. Dispatched events deleted: ${eventsDeleted}; replay audit records deleted: ${auditsDeleted}.\n`,
  );
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (!['replay', 'prune'].includes(command ?? '')) {
    throw new Error(
      'Usage: document-processing:replay --event-id <id> --actor <operator> --reason <reason> | document-processing:prune [--dry-run]',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    if (command === 'replay') await replayDeadLetter(prisma);
    else await pruneProcessed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `Document processing operation failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
