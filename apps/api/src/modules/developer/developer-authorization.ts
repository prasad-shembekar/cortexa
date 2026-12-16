import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { lockActiveAccount } from '../auth/active-account-lock';
import { lockActiveOrganization } from '../organization/organization-erasure.service';

export async function requireDeveloperAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
) {
  const membership = await tx.organizationMember.findFirst({
    where: {
      userId,
      organizationId,
      user: { deletedAt: null },
      organization: { deletionRequestedAt: null },
    },
    select: { role: true },
  });
  if (!membership) throw new NotFoundException('Organization not found.');
  if (membership.role !== 'OWNER' && membership.role !== 'ADMIN') {
    throw new ForbiddenException(
      'Only organization administrators can manage developer settings.',
    );
  }
}

export async function lockDeveloperAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
) {
  await lockActiveAccount(tx, userId);
  await lockActiveOrganization(tx, organizationId);
  await requireDeveloperAdmin(tx, userId, organizationId);
}

export function recordDeveloperAudit(
  tx: Prisma.TransactionClient,
  event: {
    actorId: string;
    organizationId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    metadata?: Prisma.InputJsonValue;
  },
) {
  return tx.auditLog.create({ data: { id: randomUUID(), ...event } });
}
