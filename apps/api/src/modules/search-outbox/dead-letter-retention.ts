import { Prisma } from '@prisma/client';

const tables = {
  search: Prisma.sql`"SearchOutboxEvent"`,
  documents: Prisma.sql`"DocumentProcessingOutboxEvent"`,
  embeddings: Prisma.sql`"EmbeddingOutboxEvent"`,
};

export type OutboxQueue = keyof typeof tables;

export async function resolveDeadLetter(
  tx: Prisma.TransactionClient,
  resolution: {
    queue: OutboxQueue;
    eventId: string;
    actor: string;
    reason: string;
  },
  apply: boolean,
) {
  const table = tables[resolution.queue];
  const predicate = Prisma.sql`"id" = ${resolution.eventId} AND "status" = 'DEAD_LETTER'`;
  const [event] = await tx.$queryRaw<{ attempts: number; createdAt: Date }[]>(
    apply
      ? Prisma.sql`DELETE FROM ${table} WHERE ${predicate} RETURNING "attempts", "createdAt"`
      : Prisma.sql`SELECT "attempts", "createdAt" FROM ${table} WHERE ${predicate}`,
  );
  if (!event)
    throw new Error(
      'The selected event is unavailable or no longer in DEAD_LETTER.',
    );
  if (apply) {
    await tx.outboxDeadLetterResolution.create({
      data: {
        ...resolution,
        attempts: event.attempts,
        eventCreatedAt: event.createdAt,
      },
    });
  }
  return {
    apply,
    queue: resolution.queue,
    eventId: resolution.eventId,
    attempts: event.attempts,
  };
}

export function pruneResolvedDeadLetters(tx: Prisma.TransactionClient) {
  return tx.$executeRaw`
    WITH expired AS (
      SELECT "queue", "eventId" FROM "OutboxDeadLetterResolution"
      WHERE "resolvedAt" < NOW() - INTERVAL '365 days'
      ORDER BY "resolvedAt", "queue", "eventId" LIMIT 1000 FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "OutboxDeadLetterResolution" record USING expired
    WHERE record."queue" = expired."queue" AND record."eventId" = expired."eventId"
  `;
}
