import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AccountActionPurpose } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { sendTransactionalMail } from '../../common/mail/transactional-mail';
import { PrismaService } from '../../database/prisma/prisma.service';
import { accountActionHash, accountActionToken } from './account-action-token';

interface ClaimedAccountMail {
  id: string;
  email: string;
  purpose: AccountActionPurpose;
  tokenHash: string;
  attempts: number;
}

@Injectable()
export class AccountMailWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    if (this.config.get<string>('INVITATION_MAIL_API_KEY')) this.schedule();
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule() {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.poll().finally(() => this.schedule());
    }, 3_000);
  }

  private async poll() {
    try {
      const [job] = await this.prisma.$queryRaw<ClaimedAccountMail[]>`
        WITH candidate AS (
          SELECT "id" FROM "AccountAction"
          WHERE "availableAt" <= NOW() AND "expiresAt" > NOW()
            AND "consumedAt" IS NULL AND "sentAt" IS NULL AND "attempts" < 8
          ORDER BY "availableAt", "id" FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE "AccountAction" AS action
          SET "attempts" = "attempts" + 1, "availableAt" = NOW() + INTERVAL '1 minute'
          FROM candidate WHERE action."id" = candidate."id"
          RETURNING action."id", action."email", action."purpose", action."tokenHash", action."attempts"
      `;
      if (job) await this.deliver(job);
    } catch {
      this.logger.error('Account email queue could not be processed');
    }
  }

  private async deliver(job: ClaimedAccountMail) {
    const where = {
      id: job.id,
      attempts: job.attempts,
      consumedAt: null,
      sentAt: null,
    };
    const active = await this.prisma.accountAction.findFirst({
      where: {
        ...where,
        expiresAt: { gt: new Date() },
        user: { email: job.email, deletedAt: null },
      },
      select: { id: true },
    });
    if (!active) return;

    const token = accountActionToken(
      job.id,
      job.purpose,
      this.config.getOrThrow<string>('INVITATION_MAIL_TOKEN_KEY'),
    );
    if (accountActionHash(token) !== job.tokenHash) {
      await this.prisma.accountAction.updateMany({
        where,
        data: { availableAt: null, lastError: 'TOKEN_KEY_CHANGED' },
      });
      return;
    }
    const verify = job.purpose === 'VERIFY_EMAIL';
    const link = new URL(
      verify ? '/verify-email' : '/reset-password',
      this.config.getOrThrow<string>('INVITATION_MAIL_ORIGIN'),
    );
    link.hash = new URLSearchParams({ token }).toString();
    const subject = verify
      ? 'Verify your Cortexa email'
      : 'Reset your Cortexa password';
    const result = await sendTransactionalMail(this.config, {
      idempotencyKey: 'cortexa-account/' + job.id,
      to: job.email,
      subject,
      text: subject + ' using this one-time link:\n\n' + link.href,
    });
    const retry = !result.accepted && result.retryable && job.attempts < 8;
    await this.prisma.accountAction.updateMany({
      where,
      data: {
        sentAt: result.accepted ? new Date() : null,
        availableAt: retry
          ? new Date(Date.now() + 15_000 * 2 ** (job.attempts - 1))
          : null,
        lastError: result.accepted ? null : result.error,
      },
    });
  }
}
