import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountActionPurpose, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PasswordService } from '../../common/security';
import { PrismaService } from '../../database/prisma/prisma.service';
import { accountActionHash, accountActionToken } from './account-action-token';

const ACTION_LIFETIME = {
  VERIFY_EMAIL: 60 * 60 * 1_000,
  RESET_PASSWORD: 30 * 60 * 1_000,
} as const;

@Injectable()
export class AccountLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
  ) {}

  prepareRegistration(email: string) {
    const key = this.mailKey();
    const required = this.config.get<boolean>(
      'REQUIRE_EMAIL_VERIFICATION',
      false,
    );
    if (required && !key) {
      throw new ServiceUnavailableException(
        'Account registration requires configured verification email.',
      );
    }
    return key
      ? this.prepare(email, AccountActionPurpose.VERIFY_EMAIL, key)
      : undefined;
  }

  async requestAction(email: string, purpose: AccountActionPurpose) {
    const key = this.mailKey();
    if (!key)
      throw new ServiceUnavailableException('Account email is unavailable.');

    await this.prisma.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { id: string; emailVerifiedAt: Date | null }[]
      >`
        SELECT "id", "emailVerifiedAt" FROM "User"
        WHERE "email" = ${email} AND "deletedAt" IS NULL FOR UPDATE
      `;
      if (
        !user ||
        (purpose === AccountActionPurpose.VERIFY_EMAIL && user.emailVerifiedAt)
      )
        return;

      const where = { userId_purpose: { userId: user.id, purpose } };
      const previous = await tx.accountAction.findUnique({
        where,
        select: { issuedAt: true },
      });
      if (previous && Date.now() - previous.issuedAt.getTime() < 60_000) return;

      const action = this.prepare(email, purpose, key);
      await tx.accountAction.upsert({
        where,
        create: { ...action, userId: user.id },
        update: {
          ...action,
          consumedAt: null,
          sentAt: null,
          lastError: null,
          attempts: 0,
        },
      });
    });
    return { accepted: true };
  }

  async verifyEmail(token: string) {
    await this.consume(
      token,
      AccountActionPurpose.VERIFY_EMAIL,
      async (tx, userId) => {
        await tx.user.update({
          where: { id: userId },
          data: { emailVerifiedAt: new Date() },
        });
      },
    );
    return { verified: true };
  }

  async resetPassword(token: string, password: string) {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException(
        'Password must use at most 72 UTF-8 bytes.',
      );
    }
    const existing = await this.prisma.accountAction.findFirst({
      where: {
        tokenHash: accountActionHash(token),
        purpose: 'RESET_PASSWORD',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!existing) throw this.invalidToken();

    const passwordHash = await this.passwords.hash(password);
    await this.consume(
      token,
      AccountActionPurpose.RESET_PASSWORD,
      async (tx, userId) => {
        await tx.user.update({ where: { id: userId }, data: { passwordHash } });
        await tx.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      },
    );
    return { reset: true };
  }

  private async consume(
    token: string,
    purpose: AccountActionPurpose,
    apply: (tx: Prisma.TransactionClient, userId: string) => Promise<void>,
  ) {
    const tokenHash = accountActionHash(token);
    await this.prisma.$transaction(async (tx) => {
      const action = await tx.accountAction.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, email: true },
      });
      if (!action) throw this.invalidToken();

      // Use the same lock order as mail re-issuance and password-based login.
      const [user] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${action.userId}
          AND "email" = ${action.email} AND "deletedAt" IS NULL FOR UPDATE
      `;
      if (!user) throw this.invalidToken();
      const now = new Date();
      const consumed = await tx.accountAction.updateMany({
        where: {
          id: action.id,
          tokenHash,
          purpose,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now, availableAt: null },
      });
      if (consumed.count !== 1) throw this.invalidToken();
      await apply(tx, action.userId);
    });
  }

  isMailConfigured() {
    return Boolean(this.mailKey());
  }

  private mailKey() {
    const key = this.config.get<string>('INVITATION_MAIL_TOKEN_KEY');
    return this.config.get<string>('INVITATION_MAIL_API_KEY') && key
      ? key
      : undefined;
  }

  private prepare(email: string, purpose: AccountActionPurpose, key: string) {
    const now = new Date();
    const id = randomUUID();
    return {
      id,
      email,
      purpose,
      tokenHash: accountActionHash(accountActionToken(id, purpose, key)),
      issuedAt: now,
      expiresAt: new Date(now.getTime() + ACTION_LIFETIME[purpose]),
      availableAt: now,
    };
  }

  private invalidToken() {
    return new BadRequestException(
      'This link is invalid, expired or already used.',
    );
  }
}
