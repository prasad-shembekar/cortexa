import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { invitationMailToken } from './invitation-mail';

const RETRY_WINDOW_HOURS = 20;
const MAX_ATTEMPTS = 8;
const POLL_INTERVAL_MS = 3_000;

interface ClaimedInvitation {
  id: string;
  email: string;
  tokenHash: string;
  mailAttempts: number;
}

@Injectable()
export class InvitationMailWorker implements OnModuleInit, OnModuleDestroy {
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
    }, POLL_INTERVAL_MS);
  }

  private async poll() {
    try {
      const cutoff = new Date(
        Date.now() - RETRY_WINDOW_HOURS * 60 * 60 * 1_000,
      );
      await this.prisma.organizationInvitation.updateMany({
        where: {
          mailStatus: { in: ['QUEUED', 'SENDING'] },
          status: 'PENDING',
          createdAt: { lte: cutoff },
          mailAvailableAt: { lte: new Date() },
        },
        data: {
          mailStatus: 'FAILED',
          mailAvailableAt: null,
          mailError: 'DELIVERY_WINDOW_EXPIRED',
        },
      });
      const [job] = await this.prisma.$queryRaw<ClaimedInvitation[]>`
        WITH candidate AS (
          SELECT "id" FROM "OrganizationInvitation"
          WHERE "status" = 'PENDING' AND "expiresAt" > NOW()
            AND "mailStatus" IN ('QUEUED', 'SENDING') AND "mailAvailableAt" <= NOW()
            AND "createdAt" > ${cutoff}
          ORDER BY "mailAvailableAt", "id"
          FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE "OrganizationInvitation" AS invite
        SET "mailStatus" = 'SENDING', "mailAttempts" = "mailAttempts" + 1,
            "mailAvailableAt" = NOW() + INTERVAL '1 minute'
        FROM candidate WHERE invite."id" = candidate."id"
        RETURNING invite."id", invite."email", invite."tokenHash", invite."mailAttempts"
      `;
      if (job) await this.deliver(job);
    } catch {
      this.logger.error('Invitation mail queue could not be processed');
    }
  }

  private async deliver(job: ClaimedInvitation) {
    const where = {
      id: job.id,
      status: 'PENDING' as const,
      mailStatus: 'SENDING' as const,
      mailAttempts: job.mailAttempts,
    };
    const deliverable = await this.prisma.organizationInvitation.findFirst({
      where: { ...where, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!deliverable) return;

    const key = this.config.getOrThrow<string>('INVITATION_MAIL_TOKEN_KEY');
    const token = invitationMailToken(job.id, key);
    if (createHash('sha256').update(token).digest('hex') !== job.tokenHash) {
      await this.prisma.organizationInvitation.updateMany({
        where,
        data: {
          mailStatus: 'FAILED',
          mailAvailableAt: null,
          mailError: 'TOKEN_KEY_CHANGED',
        },
      });
      return;
    }

    const link = new URL(
      '/invitations/accept',
      this.config.getOrThrow<string>('INVITATION_MAIL_ORIGIN'),
    );
    link.hash = new URLSearchParams({ token }).toString();
    let retryable = true;
    let error = 'PROVIDER_UNREACHABLE';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization:
            'Bearer ' +
            this.config.getOrThrow<string>('INVITATION_MAIL_API_KEY'),
          'Content-Type': 'application/json',
          'Idempotency-Key': 'cortexa-invitation/' + job.id,
        },
        body: JSON.stringify({
          from: this.config.getOrThrow<string>('INVITATION_MAIL_FROM'),
          to: [job.email],
          subject: 'You have a Cortexa invitation',
          text:
            'Sign in with this email address and accept your Cortexa invitation:\n\n' +
            link.href,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.ok) {
        await this.prisma.organizationInvitation.updateMany({
          where,
          data: { mailStatus: 'SENT', mailAvailableAt: null, mailError: null },
        });
        return;
      }
      retryable =
        [408, 409, 429].includes(response.status) || response.status >= 500;
      error = 'PROVIDER_HTTP_' + response.status;
    } catch {
      // An ambiguous network or database failure can retry under the same key.
    }

    const retry = retryable && job.mailAttempts < MAX_ATTEMPTS;
    await this.prisma.organizationInvitation.updateMany({
      where,
      data: {
        mailStatus: retry ? 'QUEUED' : 'FAILED',
        mailAvailableAt: retry
          ? new Date(Date.now() + 30_000 * 2 ** (job.mailAttempts - 1))
          : null,
        mailError: error,
      },
    });
  }
}
