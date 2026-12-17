import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { parseArgs } from 'node:util';
import {
  integrationCredentialKey,
  rewrapIntegrationCredentials,
} from './integration-credentials';

async function run() {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string' },
      after: { type: 'string', default: '' },
      limit: { type: 'string', default: '200' },
      apply: { type: 'boolean', default: false },
    },
  });
  const { kind, after, apply } = values;
  const limit = Number(values.limit);
  const connectionString = process.env.DATABASE_URL;
  const current = integrationCredentialKey(
    process.env.INTEGRATION_CREDENTIAL_KEY,
  );
  const previous = integrationCredentialKey(
    process.env.INTEGRATION_PREVIOUS_CREDENTIAL_KEY,
  );
  if (
    !connectionString ||
    !current ||
    (kind !== 'webhook' && kind !== 'integration') ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500
  ) {
    throw new Error(
      'Supply the database and current key, then use --kind webhook|integration [--after ID] [--limit 1–500] [--apply].',
    );
  }
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const page = { orderBy: { id: 'asc' as const }, take: limit };
  try {
    const result = await db.$transaction(
      async (tx) => {
        const rows =
          kind === 'webhook'
            ? (
                await tx.webhookEndpoint.findMany({
                  ...page,
                  where: { id: { gt: after }, encryptedConfig: { not: null } },
                  select: { id: true, encryptedConfig: true },
                })
              ).map(({ id, encryptedConfig }) => ({
                id,
                encrypted: encryptedConfig!,
              }))
            : (
                await tx.workspaceIntegration.findMany({
                  ...page,
                  where: { id: { gt: after }, encryptedToken: { not: null } },
                  select: { id: true, encryptedToken: true },
                })
              ).map(({ id, encryptedToken }) => ({
                id,
                encrypted: encryptedToken!,
              }));
        let needsRotation = 0;
        let rotated = 0;
        for (const { id, encrypted } of rows) {
          const replacement = rewrapIntegrationCredentials(
            current,
            previous,
            `${kind}:${id}`,
            encrypted,
          );
          if (replacement === null) continue;
          needsRotation++;
          if (!apply) continue;
          const changed =
            kind === 'webhook'
              ? await tx.webhookEndpoint.updateMany({
                  where: { id, encryptedConfig: encrypted },
                  data: { encryptedConfig: replacement },
                })
              : await tx.workspaceIntegration.updateMany({
                  where: { id, encryptedToken: encrypted },
                  data: { encryptedToken: replacement },
                });
          rotated += changed.count;
        }
        return {
          scanned: rows.length,
          needsRotation,
          rotated,
          nextCursor: rows.length === limit ? rows.at(-1)?.id : undefined,
        };
      },
      { timeout: 30_000 },
    );
    console.log(JSON.stringify({ kind, apply, ...result }));
  } finally {
    await db.$disconnect();
  }
}

void run().catch(() => {
  console.error(
    'Integration rotation stopped. Check the command arguments, database connection and active key versions.',
  );
  process.exitCode = 1;
});
