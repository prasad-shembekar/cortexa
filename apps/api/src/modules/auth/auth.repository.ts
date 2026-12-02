import { Injectable } from '@nestjs/common';
import { RefreshToken, User } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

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

  async createUser(data: {
    id: string;
    email: string;
    displayName: string;
    passwordHash: string;
  }): Promise<User> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({ data });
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

  async createRefreshToken(data: {
    id: string;
    jti: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    device?: string;
    ipAddress?: string;
  }): Promise<RefreshToken> {
    return this.prisma.refreshToken.create({
      data,
    });
  }

  /**
   * Returns all active refresh tokens for a user.
   * Since refresh tokens are bcrypt-hashed, we cannot
   * query by tokenHash directly.
   */
  async findActiveRefreshTokensByUser(userId: string): Promise<RefreshToken[]> {
    return this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async rotateRefreshToken(
    currentTokenId: string,
    replacement: {
      id: string;
      jti: string;
      userId: string;
      tokenHash: string;
      expiresAt: Date;
    },
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.refreshToken.updateMany({
        where: {
          id: currentTokenId,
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

  async revokeRefreshToken(id: string): Promise<RefreshToken> {
    return this.prisma.refreshToken.update({
      where: {
        id,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<{ count: number }> {
    return this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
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
