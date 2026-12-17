import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockActiveOrganization } from '../organization/organization-erasure.service';
import { lockActiveAccount } from './active-account-lock';

export async function requireArchiveAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  lock = false,
) {
  const [member] = await tx.$queryRaw<{ role: string }[]>`
    SELECT member."role" FROM "OrganizationMember" member
    JOIN "Organization" organization ON organization."id" = member."organizationId"
    JOIN "User" account ON account."id" = member."userId"
    WHERE member."userId" = ${userId} AND member."organizationId" = ${organizationId}
      AND organization."deletionRequestedAt" IS NULL AND account."deletedAt" IS NULL
    ${lock ? Prisma.sql`FOR UPDATE OF member` : Prisma.empty}
  `;
  if (!member) throw new NotFoundException('Organization not found.');
  if (member.role === 'MEMBER') {
    throw new ForbiddenException(
      'Only owners and administrators can export the organization.',
    );
  }
}

export async function lockArchiveOwner(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string | null,
) {
  await lockActiveAccount(tx, userId);
  if (organizationId) {
    await lockActiveOrganization(tx, organizationId);
    await requireArchiveAdmin(tx, userId, organizationId, true);
  }
}
