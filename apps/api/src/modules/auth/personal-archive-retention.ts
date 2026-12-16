import type { Prisma } from '@prisma/client';

export async function revokePersonalArchive(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const [archive] = await tx.$queryRaw<{ objectKey: string | null }[]>`
    SELECT "objectKey" FROM "PersonalArchive" WHERE "userId" = ${userId} FOR UPDATE
  `;
  if (archive?.objectKey) {
    await tx.managedObjectDeletion.upsert({
      where: { key: archive.objectKey },
      create: { key: archive.objectKey },
      update: { availableAt: new Date() },
    });
  }
  await tx.personalArchive.deleteMany({ where: { userId } });
}
