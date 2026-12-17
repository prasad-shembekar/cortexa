import { Prisma, SearchOutboxEntityType } from '@prisma/client';

type RecoveryScope = {
  workspaceId: string;
  cursor: string;
  limit: number;
  apply: boolean;
  refresh?: boolean;
};
type RecoveryKind = 'content' | 'folder' | 'embedding';

export async function queueRecoveryPage(
  tx: Prisma.TransactionClient,
  kind: RecoveryKind,
  scope: RecoveryScope,
  embedding: { provider: string; model: string; dimensions: number },
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cortexa-recovery:' + scope.workspaceId}))`;
  const { workspaceId, cursor, limit, apply } = scope;
  const workspace = await tx.workspace.findFirst({
    where: {
      id: workspaceId,
      OR: [
        { organization: { deletionRequestedAt: null } },
        { ownerUser: { deletedAt: null } },
      ],
    },
    select: { id: true },
  });
  if (!workspace) throw new Error('An active workspace is required');

  const keys = {
    where: { id: { gt: cursor }, workspaceId },
    take: limit,
    orderBy: { id: 'asc' as const },
    select: { id: true, userId: true },
  };
  const entries =
    kind === 'content'
      ? await tx.content.findMany(keys)
      : kind === 'folder'
        ? await tx.folder.findMany(keys)
        : await tx.$queryRaw<{ id: string; userId: string }[]>`
      SELECT chunk."id", content."userId"
      FROM "DocumentChunk" chunk
      JOIN "Content" content ON content."id" = chunk."contentId"
      JOIN "Attachment" attachment ON attachment."id" = chunk."attachmentId"
        AND attachment."contentId" = content."id"
      WHERE chunk."id" > ${cursor} AND content."workspaceId" = ${workspaceId}
        AND content."deletedAt" IS NULL AND attachment."scanState" = 'CLEAN'
        AND attachment."scanDigest" IS NOT NULL
        AND (${scope.refresh === true} OR NOT EXISTS (
          SELECT 1 FROM "ChunkEmbedding" existing WHERE existing."chunkId" = chunk."id"
            AND existing."provider" = ${embedding.provider} AND existing."model" = ${embedding.model}
            AND existing."dimensions" = ${embedding.dimensions}
        ))
      ORDER BY chunk."id" LIMIT ${limit}
    `;
  const nextCursor = entries.length === limit ? entries.at(-1)?.id : undefined;
  if (!apply || entries.length === 0)
    return { scanned: entries.length, queued: 0, nextCursor };

  const ids = entries.map(({ id }) => id);
  let queued: number;
  if (kind === 'embedding') {
    const created = await tx.embeddingOutboxEvent.createMany({
      data: entries.map(({ id, userId }) => ({
        chunkId: id,
        userId,
        provider: embedding.provider,
        model: embedding.model,
      })),
      skipDuplicates: true,
    });
    const reset = await tx.embeddingOutboxEvent.updateMany({
      where: {
        chunkId: { in: ids },
        provider: embedding.provider,
        model: embedding.model,
        status: 'PROCESSED',
      },
      data: {
        status: 'PENDING',
        attempts: 0,
        lockedAt: null,
        availableAt: new Date(),
        lastError: null,
        processedAt: null,
      },
    });
    queued = created.count + reset.count;
  } else {
    const entityType =
      kind === 'content'
        ? SearchOutboxEntityType.CONTENT
        : SearchOutboxEntityType.FOLDER;
    const existing = await tx.searchOutboxEvent.findMany({
      where: {
        entityType,
        entityId: { in: ids },
        status: { in: ['PENDING', 'PROCESSING'] },
      },
      select: { entityId: true },
    });
    const pending = new Set(existing.map(({ entityId }) => entityId));
    const rows: Prisma.SearchOutboxEventCreateManyInput[] = entries
      .filter(({ id }) => !pending.has(id))
      .map(({ id, userId }) => ({
        entityType,
        entityId: id,
        userId,
        operation: 'UPSERT',
      }));
    queued = rows.length
      ? (await tx.searchOutboxEvent.createMany({ data: rows })).count
      : 0;
  }
  return { scanned: entries.length, queued, nextCursor };
}
