import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from './active-account-lock';
import { AuthService } from './auth.service';
import { revokePersonalArchive } from './personal-archive-retention';

@Injectable()
export class AccountErasureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async request(userId: string, password: string): Promise<void> {
    const confirmed = await this.auth.confirmPassword(userId, password);

    try {
      await this.prisma.$transaction(
        async (tx) => {
          await lockActiveAccount(tx, userId);
          const soleOwnership = await tx.organizationMember.findFirst({
            where: {
              userId,
              role: 'OWNER',
              organization: {
                members: {
                  none: {
                    userId: { not: userId },
                    role: 'OWNER',
                    user: { deletedAt: null },
                  },
                },
              },
            },
            select: { id: true },
          });
          if (soleOwnership) {
            throw new ConflictException(
              'Transfer ownership of organizations where you are the sole owner before deleting your account.',
            );
          }
          const disabled = await tx.user.updateMany({
            where: { id: userId, passwordHash: confirmed.passwordHash },
            data: {
              deletedAt: new Date(),
              email: `${randomUUID()}@deleted.invalid`,
              displayName: 'Deleted account',
              passwordHash: '',
              avatarUrl: null,
              bio: null,
              emailVerifiedAt: null,
              lastLoginAt: null,
              locale: 'en-IN',
              timezone: 'UTC',
              theme: 'system',
              notificationEmailEnabled: false,
              requiresEmailVerification: false,
            },
          });
          if (disabled.count !== 1) {
            throw new ConflictException('Your password changed. Try again.');
          }

          await tx.authSession.deleteMany({ where: { userId } });
          await revokePersonalArchive(tx, userId);
          await tx.refreshToken.deleteMany({ where: { userId } });
          await tx.accountAction.deleteMany({ where: { userId } });
          await tx.assistantMemoryPreference.deleteMany({ where: { userId } });
          await tx.researchRun.deleteMany({ where: { userId } });
          await tx.workspaceIntegration.updateMany({
            where: { createdById: userId, status: { not: 'DISCONNECTED' } },
            data: {
              status: 'DISCONNECTED',
              encryptedToken: null,
              lease: null,
              leaseExpiresAt: null,
            },
          });
          await tx.organizationMember.deleteMany({ where: { userId } });
          await tx.organizationInvitation.deleteMany({
            where: {
              OR: [{ email: confirmed.email }, { invitedById: userId }],
            },
          });
          await tx.notification.deleteMany({ where: { userId } });
          await tx.notification.updateMany({
            where: {
              type: 'ORGANIZATION_INVITATION_ACCEPTED',
              body: confirmed.email,
            },
            data: { body: null },
          });
          await tx.auditLog.updateMany({
            where: { actorId: userId },
            data: { ipAddress: null, metadata: Prisma.DbNull },
          });
          await tx.accountErasure.create({ data: { userId } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Your account or memberships changed. Try again.',
        );
      }
      throw error;
    }
  }
}
