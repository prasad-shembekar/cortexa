import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';
import { AuthService } from '../auth/auth.service';
import { revokeArchives } from '../auth/personal-archive-retention';
import { openStripeSubscription } from '../billing/billing-subscription';

export async function lockActiveOrganization(
  tx: Prisma.TransactionClient,
  organizationId: string,
) {
  const [organization] = await tx.$queryRaw<{ name: string }[]>`
    SELECT "name" FROM "Organization"
    WHERE "id" = ${organizationId} AND "deletionRequestedAt" IS NULL
    FOR UPDATE
  `;
  if (!organization) throw new NotFoundException('Organization not found.');
  return organization;
}

@Injectable()
export class OrganizationErasureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async request(
    userId: string,
    organizationId: string,
    name: string,
    password: string,
  ) {
    const confirmed = await this.auth.confirmPassword(userId, password);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await lockActiveAccount(tx, userId);
          const current = await tx.user.findUnique({
            where: { id: userId },
            select: { passwordHash: true },
          });
          if (current?.passwordHash !== confirmed.passwordHash) {
            throw new ConflictException('Your password changed. Try again.');
          }
          const membership = await tx.organizationMember.findUnique({
            where: { organizationId_userId: { organizationId, userId } },
            select: { role: true },
          });
          if (!membership)
            throw new NotFoundException('Organization not found.');
          if (membership.role !== 'OWNER')
            throw new ForbiddenException(
              'Only an owner can delete the organization.',
            );
          const organization = await lockActiveOrganization(tx, organizationId);
          if (organization.name !== name)
            throw new ConflictException(
              'Enter the exact organization name to confirm deletion.',
            );
          const billing = await tx.billingAccount.findUnique({
            where: { organizationId },
            select: {
              customerId: true,
              subscriptionStatus: true,
              checkoutExpiresAt: true,
            },
          });
          if (
            openStripeSubscription(billing?.subscriptionStatus) ||
            (billing?.checkoutExpiresAt &&
              billing.checkoutExpiresAt > new Date())
          ) {
            throw new ConflictException(
              'Close checkout and end active billing before deleting this organization.',
            );
          }
          if (billing?.customerId) {
            const queued = await tx.billingWebhookEvent.count({
              where: {
                customerId: billing.customerId,
                completedAt: null,
                failedAt: null,
              },
            });
            if (queued)
              throw new ConflictException(
                'Wait for billing to finish synchronizing before deleting this organization.',
              );
          }

          await tx.organization.update({
            where: { id: organizationId },
            data: { deletionRequestedAt: new Date() },
          });
          await revokeArchives(tx, { organizationId });
          await tx.organizationMember.deleteMany({ where: { organizationId } });
          await tx.organizationInvitation.deleteMany({
            where: { organizationId },
          });
          await tx.notification.deleteMany({
            where: { resourceType: 'ORGANIZATION', resourceId: organizationId },
          });
          await tx.auditLog.create({
            data: {
              id: randomUUID(),
              actorId: userId,
              organizationId,
              action: 'ORGANIZATION_DELETION_REQUESTED',
              resourceType: 'ORGANIZATION',
              resourceId: organizationId,
            },
          });
          await tx.organizationErasure.create({
            data: { organizationId, requestedById: userId },
          });
          return { accepted: true };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException('The organization changed. Try again.');
      }
      throw error;
    }
  }
}
