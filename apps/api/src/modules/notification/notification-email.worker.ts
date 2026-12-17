import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma/prisma.service';
import { LoggerService } from '../../common/logger/logger.service';
import { sendTransactionalMail } from '../../common/mail/transactional-mail';

interface Claim {
  id: string;
  userId: string;
  emailAttempts: number;
}

@Injectable()
export class NotificationEmailWorker implements OnModuleInit, OnModuleDestroy {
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
      const cutoff = new Date(Date.now() - 8 * 60 * 60 * 1000);
      await this.prisma.notification.updateMany({
        where: {
          emailAvailableAt: { lte: new Date() },
          emailSentAt: null,
          OR: [{ createdAt: { lte: cutoff } }, { emailAttempts: { gte: 8 } }],
        },
        data: {
          emailAvailableAt: null,
          emailLastError: 'DELIVERY_WINDOW_EXPIRED',
        },
      });
      const [claim] = await this.prisma.$queryRaw<Claim[]>`
        WITH candidate AS (
          SELECT "id" FROM "Notification"
          WHERE "emailAvailableAt" <= NOW() AND "emailSentAt" IS NULL
            AND "emailAttempts" < 8 AND "createdAt" > ${cutoff}
          ORDER BY "emailAvailableAt", "id" FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE "Notification" AS notice
        SET "emailAttempts" = "emailAttempts" + 1,
            "emailAvailableAt" = NOW() + INTERVAL '1 minute'
        FROM candidate WHERE notice."id" = candidate."id"
        RETURNING notice."id", notice."userId", notice."emailAttempts"
      `;
      if (claim) await this.deliver(claim);
    } catch {
      this.logger.error(
        'Workspace notification email queue could not be processed',
      );
    }
  }

  private async deliver(claim: Claim) {
    const lease = {
      id: claim.id,
      emailAttempts: claim.emailAttempts,
      emailAvailableAt: { not: null },
      emailSentAt: null,
    };
    const target = await this.prisma.notification.findFirst({
      where: {
        ...lease,
        workspace: {
          organization: { members: { some: { userId: claim.userId } } },
        },
        content: { deletedAt: null },
        user: {
          emailVerifiedAt: { not: null },
          notificationEmailEnabled: true,
          deletedAt: null,
        },
      },
      select: { user: { select: { email: true } } },
    });
    if (!target) {
      await this.prisma.notification.updateMany({
        where: lease,
        data: {
          emailAvailableAt: null,
          emailLastError: 'RECIPIENT_UNAVAILABLE',
        },
      });
      return;
    }
    const link = new URL(
      '/notifications',
      this.config.getOrThrow<string>('INVITATION_MAIL_ORIGIN'),
    );
    // Keep collaborator identities, document names and comment bodies in the inbox.
    const result = await sendTransactionalMail(this.config, {
      idempotencyKey: 'cortexa-notification/' + claim.id,
      to: target.user.email,
      subject: 'New activity in Cortexa',
      text:
        'You have new workspace activity. Sign in to view your inbox: ' +
        link.href,
    });
    const retry =
      result.retryable && !result.accepted && claim.emailAttempts < 8;
    await this.prisma.notification.updateMany({
      where: lease,
      data: {
        emailSentAt: result.accepted ? new Date() : null,
        emailAvailableAt: retry
          ? new Date(Date.now() + 20_000 * 2 ** (claim.emailAttempts - 1))
          : null,
        emailLastError: result.accepted ? null : result.error,
      },
    });
  }
}
