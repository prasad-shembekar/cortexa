import {
  Prisma,
  SearchOutboxEntityType,
  SearchOutboxOperation,
} from '@prisma/client';

interface SearchOutboxEventInput {
  entityType: SearchOutboxEntityType;
  entityId: string;
  userId: string;
  operation: SearchOutboxOperation;
}

/**
 * Persist a search synchronization intent in the same PostgreSQL transaction
 * as the aggregate mutation. The event intentionally has no FK to the
 * aggregate so DELETE intents remain durable after the aggregate is removed.
 */
export async function appendSearchOutboxEvent(
  transaction: Prisma.TransactionClient,
  input: SearchOutboxEventInput,
): Promise<void> {
  await transaction.searchOutboxEvent.create({
    data: input,
  });
}
