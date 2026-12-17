import { Prisma } from '@prisma/client';

export async function revokePersonalArchive(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  await revokeArchives(tx, { userId, organizationId: null });
}

export async function revokeArchives(
  tx: Prisma.TransactionClient,
  scope:
    | { userId: string; organizationId?: string | null }
    | { organizationId: string },
) {
  const actor =
    'userId' in scope
      ? Prisma.sql`AND "userId" = ${scope.userId}`
      : Prisma.empty;
  const organization =
    scope.organizationId === undefined
      ? Prisma.empty
      : Prisma.sql`AND "organizationId" IS NOT DISTINCT FROM ${scope.organizationId}::text`;
  const archives = await tx.$queryRaw<{ objectKey: string | null }[]>`
    WITH targets AS (
      SELECT "id" FROM "PersonalArchive"
      WHERE TRUE ${actor} ${organization} ORDER BY "id" FOR UPDATE
    )
    DELETE FROM "PersonalArchive" archive USING targets
    WHERE archive."id" = targets."id" RETURNING archive."objectKey"
  `;
  for (const { objectKey } of archives) {
    if (!objectKey) continue;
    await tx.managedObjectDeletion.upsert({
      where: { key: objectKey },
      create: { key: objectKey },
      update: { availableAt: new Date() },
    });
  }
}
