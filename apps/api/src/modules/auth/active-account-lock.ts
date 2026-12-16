import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function lockActiveAccount(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const [user] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User"
    WHERE "id" = ${userId} AND "deletedAt" IS NULL FOR UPDATE
  `;
  if (!user) throw new ForbiddenException('This account is unavailable.');
}
