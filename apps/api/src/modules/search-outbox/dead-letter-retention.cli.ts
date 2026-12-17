import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { parseArgs } from 'node:util';
import {
  pruneResolvedDeadLetters,
  resolveDeadLetter,
} from './dead-letter-retention';

async function main() {
  const { values } = parseArgs({
    options: {
      queue: { type: 'string' },
      'event-id': { type: 'string' },
      actor: { type: 'string' },
      reason: { type: 'string' },
      apply: { type: 'boolean', default: false },
      'prune-resolved': { type: 'boolean', default: false },
    },
  });
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    if (values['prune-resolved']) {
      if (!values.apply)
        throw new Error(
          'Add --apply to prune audited records older than a year',
        );
      console.log(
        JSON.stringify({ pruned: await pruneResolvedDeadLetters(db) }),
      );
      return;
    }
    const { queue, apply } = values;
    const actor = values.actor?.trim();
    const reason = values.reason?.trim();
    const eventId = values['event-id']?.trim();
    if (
      (queue !== 'search' && queue !== 'documents' && queue !== 'embeddings') ||
      !actor ||
      actor.length > 200 ||
      !reason ||
      reason.length > 1_000 ||
      !eventId ||
      eventId.length > 200
    ) {
      throw new Error(
        'Use --queue search|documents|embeddings --event-id ID --actor NAME --reason TEXT [--apply].',
      );
    }
    console.log(
      JSON.stringify(
        await db.$transaction((tx) =>
          resolveDeadLetter(tx, { queue, eventId, actor, reason }, apply),
        ),
      ),
    );
  } finally {
    await db.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error && !('code' in error)
      ? error.message
      : 'Dead-letter retention operation failed.',
  );
  process.exitCode = 1;
});
