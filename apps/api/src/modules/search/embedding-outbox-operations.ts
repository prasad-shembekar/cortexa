import { randomUUID } from 'node:crypto';

import { PrismaPg } from '@prisma/adapter-pg';
import { EmbeddingOutboxStatus, PrismaClient } from '@prisma/client';

const BATCH_SIZE = 1_000;
const PROCESSED_RETENTION_DAYS = 30;
const REPLAY_AUDIT_RETENTION_DAYS = 365;

function readOption(name: string): string | undefined {
  const index = process.argv.indexOf('--' + name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function requiredOption(name: string, maxLength: number): string {
  const value = readOption(name)?.trim();
  if (!value || value.length > maxLength) {
    throw new Error(
      'A non-empty --' +
        name +
        ' (max ' +
        maxLength +
        ' characters) is required',
    );
  }
  return value;
}

async function replayDeadLetter(prisma: PrismaClient): Promise<void> {
  const eventId = requiredOption('event-id', 200);
  const actor = requiredOption('actor', 200);
  const reason = requiredOption('reason', 1_000);

  await prisma.$transaction(async (transaction) => {
    const event = await transaction.embeddingOutboxEvent.findUnique({
      where: { id: eventId },
      select: { status: true, attempts: true },
    });

    if (!event || event.status !== EmbeddingOutboxStatus.DEAD_LETTER) {
      throw new Error('Event does not exist or is not in DEAD_LETTER state');
    }

    const result = await transaction.embeddingOutboxEvent.updateMany({
      where: { id: eventId, status: EmbeddingOutboxStatus.DEAD_LETTER },
      data: {
        status: EmbeddingOutboxStatus.PENDING,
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

    await transaction.embeddingOutboxReplayAudit.create({
      data: {
        id: randomUUID(),
        eventId,
        actor,
        reason,
        previousAttempts: event.attempts,
      },
    });
  });

  process.stdout.write(
    'Requeued one dead-letter embedding event: ' + eventId + '\n',
  );
  process.stdout.write('Replay audit metadata was persisted.\n');
}

async function pruneProcessed(prisma: PrismaClient): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const processedBefore = new Date(
    Date.now() - PROCESSED_RETENTION_DAYS * 86_400_000,
  );
  const auditsBefore = new Date(
    Date.now() - REPLAY_AUDIT_RETENTION_DAYS * 86_400_000,
  );

  if (dryRun) {
    const [processed, audits] = await Promise.all([
      prisma.embeddingOutboxEvent.count({
        where: {
          status: EmbeddingOutboxStatus.PROCESSED,
          processedAt: { lt: processedBefore },
        },
      }),
      prisma.embeddingOutboxReplayAudit.count({
        where: { createdAt: { lt: auditsBefore } },
      }),
    ]);
    process.stdout.write(
      'Dry run: ' +
        processed +
        ' processed events and ' +
        audits +
        ' replay audit records are eligible for retention cleanup.\n',
    );
    return;
  }

  let processedDeleted = 0;
  let auditsDeleted = 0;

  while (true) {
    const candidates = await prisma.embeddingOutboxEvent.findMany({
      where: {
        status: EmbeddingOutboxStatus.PROCESSED,
        processedAt: { lt: processedBefore },
      },
      select: { id: true },
      orderBy: { processedAt: 'asc' },
      take: BATCH_SIZE,
    });
    if (candidates.length === 0) break;
    const result = await prisma.embeddingOutboxEvent.deleteMany({
      where: { id: { in: candidates.map((event) => event.id) } },
    });
    processedDeleted += result.count;
    if (candidates.length < BATCH_SIZE) break;
  }

  while (true) {
    const candidates = await prisma.embeddingOutboxReplayAudit.findMany({
      where: { createdAt: { lt: auditsBefore } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });
    if (candidates.length === 0) break;
    const result = await prisma.embeddingOutboxReplayAudit.deleteMany({
      where: { id: { in: candidates.map((audit) => audit.id) } },
    });
    auditsDeleted += result.count;
    if (candidates.length < BATCH_SIZE) break;
  }

  process.stdout.write(
    'Retention cleanup complete. Processed events deleted: ' +
      processedDeleted +
      '; replay audit records deleted: ' +
      auditsDeleted +
      '.\n',
  );
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (!['replay', 'prune'].includes(command ?? '')) {
    throw new Error(
      'Usage: embedding-outbox:replay --event-id <id> --actor <operator> ' +
        '--reason <reason> | embedding-outbox:prune [--dry-run]',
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
    'Embedding outbox operation failed: ' +
      (error instanceof Error ? error.message : 'unknown error') +
      '\n',
  );
  process.exitCode = 1;
});
