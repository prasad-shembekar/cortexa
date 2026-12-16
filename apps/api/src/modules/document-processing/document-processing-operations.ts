import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { DocumentProcessingOutboxStatus, PrismaClient } from '@prisma/client';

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

export async function replayDeadLetter(
  prisma: PrismaClient,
  {
    eventId,
    actor,
    reason,
  }: { eventId: string; actor: string; reason: string },
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const event = await transaction.documentProcessingOutboxEvent.findUnique({
      where: { id: eventId },
      select: {
        status: true,
        attempts: true,
        attachmentId: true,
      },
    });

    if (!event || event.status !== DocumentProcessingOutboxStatus.DEAD_LETTER) {
      throw new Error('Event does not exist or is not in DEAD_LETTER state');
    }

    await transaction.$queryRaw`
      SELECT "id" FROM "Attachment" WHERE "id" = ${event.attachmentId} FOR UPDATE
    `;
    const attachment = await transaction.attachment.findFirst({
      where: {
        id: event.attachmentId,
        scanState: { not: 'QUARANTINED' },
        processingStatus: { in: ['PENDING', 'FAILED'] },
        content: { deletedAt: null },
      },
      select: { content: { select: { userId: true } } },
    });
    if (!attachment) {
      throw new Error('The source attachment is no longer eligible for replay');
    }
    const active = await transaction.documentProcessingOutboxEvent.count({
      where: {
        attachmentId: event.attachmentId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });
    if (active) throw new Error('The attachment already has an active event');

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
        userId: attachment.content.userId,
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
}

export function inspectDeadLetters(prisma: PrismaClient, limit: number) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('--limit must be an integer from 1 to 100');
  }
  return prisma.documentProcessingOutboxEvent.findMany({
    where: { status: DocumentProcessingOutboxStatus.DEAD_LETTER },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: limit,
    select: { id: true, attachmentId: true, attempts: true, updatedAt: true },
  });
}

async function pruneProcessed(prisma: PrismaClient): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    const [events, audits] = await Promise.all([
      prisma.documentProcessingOutboxEvent.count({
        where: {
          status: DocumentProcessingOutboxStatus.DISPATCHED,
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
        WHERE "status" = 'DISPATCHED'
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
  if (!['inspect', 'replay', 'prune'].includes(command ?? '')) {
    throw new Error(
      'Usage: document-processing:inspect [--limit 25] | document-processing:replay --event-id <id> --actor <operator> --reason <reason> | document-processing:prune [--dry-run]',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  try {
    if (command === 'inspect') {
      const events = await inspectDeadLetters(
        prisma,
        Number(readOption('limit') ?? '25'),
      );
      process.stdout.write(`${JSON.stringify(events, null, 2)}\n`);
    } else if (command === 'replay') {
      const eventId = requiredOption('event-id', 200);
      await replayDeadLetter(prisma, {
        eventId,
        actor: requiredOption('actor', 200),
        reason: requiredOption('reason', 1_000),
      });
      process.stdout.write(
        `Requeued document processing event ${eventId}. Replay audit metadata was persisted.\n`,
      );
    } else {
      await pruneProcessed(prisma);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    process.stderr.write(
      `Document processing operation failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
    );
    process.exitCode = 1;
  });
}
