import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { parseArgs } from 'node:util';
import { OpenAICompatibleEmbeddingProvider } from './openai-compatible-embedding.provider';
import { queueRecoveryPage } from './recovery-queue';

async function main() {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string' },
      workspace: { type: 'string' },
      after: { type: 'string', default: '' },
      limit: { type: 'string', default: '200' },
      apply: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false },
    },
  });
  const { kind, workspace, apply, after } = values;
  const limit = Number(values.limit);
  const connectionString = process.env.DATABASE_URL;
  if (
    (kind !== 'content' && kind !== 'folder' && kind !== 'embedding') ||
    !workspace ||
    !connectionString ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 1000
  ) {
    throw new Error(
      'Set DATABASE_URL and pass --kind content|folder|embedding --workspace ID [--after ID] [--limit 1–1000] [--apply].',
    );
  }
  const provider = new OpenAICompatibleEmbeddingProvider(new ConfigService());
  if (kind === 'embedding' && apply && !provider.isConfigured()) {
    throw new Error(
      'Configure the embedding provider before queuing embeddings.',
    );
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const result = await prisma.$transaction((tx) =>
      queueRecoveryPage(
        tx,
        kind,
        {
          workspaceId: workspace,
          cursor: after,
          limit,
          apply,
          refresh: values.refresh,
        },
        {
          provider: provider.providerName,
          model: provider.model,
          dimensions: provider.dimensions,
        },
      ),
    );
    console.log(JSON.stringify({ kind, workspace, apply, ...result }));
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((failure: unknown) => {
  if (failure instanceof Error && !('code' in failure))
    console.error(failure.message);
  else
    console.error(
      'Recovery queue operation failed. Check the connection and schema.',
    );
  process.exitCode = 1;
});
