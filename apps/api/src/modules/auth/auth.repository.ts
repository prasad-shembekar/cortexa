import { Injectable } from '@nestjs/common';
import { Prisma, RefreshToken, User } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { UpdateAccountProfileDto } from './dto/account-profile.dto';

const accountProfile = {
  id: true,
  email: true,
  displayName: true,
  emailVerifiedAt: true,
  notificationEmailEnabled: true,
  bio: true,
  locale: true,
  timezone: true,
  theme: true,
} satisfies Prisma.UserSelect;

interface StoredRefreshToken {
  id: string;
  jti: string;
  userId: string;
  sessionId: string;
  tokenHash: string;
  expiresAt: Date;
}

@Injectable()
export class AuthRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: {
        email,
      },
    });
  }

  async findUserById(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: {
        id,
      },
    });

    return this.throwIfNotFound(user, `User '${id}' not found`);
  }

  async getProfile(id: string) {
    return this.throwIfNotFound(
      await this.prisma.user.findFirst({
        where: { id, deletedAt: null },
        select: accountProfile,
      }),
      'Account not found',
    );
  }

  updateProfile(id: string, data: UpdateAccountProfileDto) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.user.update({
        where: { id, deletedAt: null },
        data,
        select: accountProfile,
      });
      if (data.notificationEmailEnabled === false) {
        await tx.notification.updateMany({
          where: {
            userId: id,
            emailAvailableAt: { not: null },
            emailSentAt: null,
          },
          data: { emailAvailableAt: null, emailLastError: 'OPTED_OUT' },
        });
      }
      return profile;
    });
  }

  async changePassword(id: string, previousHash: string, passwordHash: string) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({
        where: { id, deletedAt: null, passwordHash: previousHash },
        data: { passwordHash },
      });
      if (changed.count !== 1) return false;
      const now = new Date();
      await tx.authSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.accountAction.updateMany({
        where: { userId: id, purpose: 'RESET_PASSWORD', consumedAt: null },
        data: { consumedAt: now, availableAt: null },
      });
      return true;
    });
  }

  async createUser(
    data: {
      id: string;
      email: string;
      displayName: string;
      passwordHash: string;
    },
    verification?: Prisma.AccountActionCreateWithoutUserInput,
  ): Promise<User> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: verification
          ? {
              ...data,
              requiresEmailVerification: true,
              accountActions: { create: verification },
            }
          : data,
      });
      await transaction.workspace.create({
        data: {
          id: `personal-${data.id}`,
          ownerUserId: user.id,
          name: 'Personal',
          slug: 'personal',
          isDefault: true,
        },
      });
      return user;
    });
  }

  async createRefreshToken(
    data: StoredRefreshToken,
    userAgent?: string,
    passwordHash?: string,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      if (passwordHash !== undefined) {
        const updated = await transaction.user.updateMany({
          where: { id: data.userId, passwordHash, deletedAt: null },
          data: { lastLoginAt: new Date() },
        });
        if (updated.count !== 1) return null;
      }
      await transaction.authSession.create({
        data: {
          id: data.sessionId,
          userId: data.userId,
          expiresAt: data.expiresAt,
          userAgent,
        },
      });
      return transaction.refreshToken.create({ data });
    });
  }

  listSessions(userId: string) {
    return this.prisma.authSession.findMany({
      where: this.activeSessionFilter(userId),
      select: {
        id: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
        lastSeenAt: true,
      },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  async isActiveSession(userId: string, id: string): Promise<boolean> {
    return !!(await this.prisma.authSession.findFirst({
      where: {
        ...this.activeSessionFilter(userId),
        id,
        user: { deletedAt: null },
      },
      select: { id: true },
    }));
  }

  private activeSessionFilter(userId: string) {
    return { userId, revokedAt: null, expiresAt: { gt: new Date() } };
  }

  async rotateRefreshToken(
    currentTokenId: string,
    replacement: StoredRefreshToken,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      // The family row serializes rotation against session revocation.
      const active = await transaction.authSession.updateMany({
        where: {
          ...this.activeSessionFilter(replacement.userId),
          id: replacement.sessionId,
          user: { deletedAt: null },
        },
        data: { lastSeenAt: new Date() },
      });
      if (active.count !== 1) return false;

      const consumed = await transaction.refreshToken.updateMany({
        where: {
          id: currentTokenId,
          sessionId: replacement.sessionId,
          userId: replacement.userId,
          revokedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },
        data: {
          revokedAt: new Date(),
        },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await transaction.refreshToken.create({
        data: replacement,
      });

      return true;
    });
  }

  revokeSessions(userId: string, id?: string) {
    return this.prisma.authSession.updateMany({
      where: { userId, id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async findRefreshTokenByJti(jti: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: {
        jti,
      },
    });
  }
}
