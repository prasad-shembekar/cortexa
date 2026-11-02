import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, SearchOutboxStatus } from '@prisma/client';

const BATCH_SIZE = 1_000;
const PROCESSED_RETENTION_DAYS = 30;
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
    const event = await transaction.searchOutboxEvent.findUnique({
      where: { id: eventId },
      select: { status: true, attempts: true },
    });

    if (!event || event.status !== SearchOutboxStatus.DEAD_LETTER) {
      throw new Error('Event does not exist or is not in DEAD_LETTER state');
    }

    const result = await transaction.searchOutboxEvent.updateMany({
      where: { id: eventId, status: SearchOutboxStatus.DEAD_LETTER },
      data: {
        status: SearchOutboxStatus.PENDING,
        attempts: 0,
        availableAt: new Date(),
        lockedAt: null,
        processedAt: null,
        lastError: null,
      },
    });

    if (result.count !== 1) {
      throw new Error('Event state changed; no replay was performed');
    }

    await transaction.searchOutboxReplayAudit.create({
      data: {
        id: randomUUID(),
        eventId,
        actor,
        reason,
        previousAttempts: event.attempts,
      },
    });
  });

  process.stdout.write(`Requeued one dead-letter event: ${eventId}\n`);
  process.stdout.write('Replay audit metadata was persisted.\n');
}

async function pruneProcessed(prisma: PrismaClient): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    const [processed, audits] = await Promise.all([
      prisma.searchOutboxEvent.count({
        where: {
          status: SearchOutboxStatus.PROCESSED,
          processedAt: {
            lt: new Date(Date.now() - PROCESSED_RETENTION_DAYS * 86_400_000),
          },
        },
      }),
      prisma.searchOutboxReplayAudit.count({
        where: {
          createdAt: {
            lt: new Date(Date.now() - REPLAY_AUDIT_RETENTION_DAYS * 86_400_000),
          },
        },
      }),
    ]);
    process.stdout.write(
      `Dry run: ${processed} processed events and ${audits} replay audit records are eligible for retention cleanup.\n`,
    );
    return;
  }

  let processedDeleted = 0;
  let auditsDeleted = 0;

  while (true) {
    const deleted = await prisma.$executeRaw`
      WITH candidates AS (
        SELECT "id"
        FROM "SearchOutboxEvent"
        WHERE "status" = 'PROCESSED'
          AND "processedAt" < NOW() - (${PROCESSED_RETENTION_DAYS} * INTERVAL '1 day')
        ORDER BY "processedAt" ASC
        LIMIT ${BATCH_SIZE}
      )
      DELETE FROM "SearchOutboxEvent" AS event
      USING candidates
      WHERE event."id" = candidates."id"
    `;
    processedDeleted += Number(deleted);
    if (Number(deleted) < BATCH_SIZE) break;
  }

  while (true) {
    const deleted = await prisma.$executeRaw`
      WITH candidates AS (
        SELECT "id"
        FROM "SearchOutboxReplayAudit"
        WHERE "createdAt" < NOW() - (${REPLAY_AUDIT_RETENTION_DAYS} * INTERVAL '1 day')
        ORDER BY "createdAt" ASC
        LIMIT ${BATCH_SIZE}
      )
      DELETE FROM "SearchOutboxReplayAudit" AS audit
      USING candidates
      WHERE audit."id" = candidates."id"
    `;
    auditsDeleted += Number(deleted);
    if (Number(deleted) < BATCH_SIZE) break;
  }

  process.stdout.write(
    `Retention cleanup complete. Processed events deleted: ${processedDeleted}; replay audit records deleted: ${auditsDeleted}.\n`,
  );
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (!['replay', 'prune'].includes(command ?? '')) {
    throw new Error(
      'Usage: outbox:replay --event-id <id> --actor <operator> --reason <reason> | outbox:prune [--dry-run]',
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
    `Search outbox operation failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
