import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  billingInvoices,
  billingSubscription,
  openStripeSubscription,
} from './billing-subscription';
import { StripeGateway } from './stripe-gateway';

const LEASE_MS = 45_000;
const MAX_ATTEMPTS = 8;

@Injectable()
export class BillingReconcileWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeGateway,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    if (this.stripe.configured()) this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.processNext().then(
        (processed) => this.schedule(processed ? 100 : 3_000),
        () => {
          this.logger.warn('Billing queue unavailable; worker will retry');
          this.schedule(5_000);
        },
      );
    }, delay);
  }

  async processNext(): Promise<boolean> {
    const lease = randomUUID();
    const claimed = await this.prisma.$transaction(async (tx) => {
      const [event] = await tx.$queryRaw<
        { id: string; customerId: string; attempts: number }[]
      >`
        SELECT "id", "customerId", "attempts" FROM "BillingWebhookEvent"
        WHERE "completedAt" IS NULL AND "failedAt" IS NULL AND "availableAt" <= NOW()
        ORDER BY "availableAt", "id" FOR UPDATE SKIP LOCKED LIMIT 1
      `;
      if (!event) return null;
      const account = await tx.billingAccount.findUnique({
        where: { customerId: event.customerId },
        select: {
          organizationId: true,
          organization: { select: { deletionRequestedAt: true } },
        },
      });
      if (!account || account.organization.deletionRequestedAt) {
        await tx.billingWebhookEvent.update({
          where: { id: event.id },
          data: { completedAt: new Date() },
        });
        return { skipped: true as const };
      }
      if (event.attempts >= MAX_ATTEMPTS) {
        await tx.billingWebhookEvent.update({
          where: { id: event.id },
          data: { failedAt: new Date() },
        });
        return { skipped: true as const };
      }
      const now = new Date();
      const until = new Date(now.getTime() + LEASE_MS);
      const acquired = await tx.billingAccount.updateMany({
        where: {
          organizationId: account.organizationId,
          OR: [{ reconcileUntil: null }, { reconcileUntil: { lte: now } }],
        },
        data: { reconcileLease: lease, reconcileUntil: until },
      });
      if (!acquired.count) {
        await tx.billingWebhookEvent.update({
          where: { id: event.id },
          data: { availableAt: new Date(now.getTime() + 3000) },
        });
        return { skipped: true as const };
      }
      const attempts = event.attempts + 1;
      await tx.billingWebhookEvent.update({
        where: { id: event.id },
        data: { attempts, availableAt: until },
      });
      return { ...event, attempts, organizationId: account.organizationId };
    });
    if (!claimed) return false;
    if ('skipped' in claimed) return true;
    const { id, customerId, organizationId, attempts } = claimed;
    const accountLease = { organizationId, customerId, reconcileLease: lease };
    try {
      const [subscriptions, invoices] = await Promise.all([
        this.stripe.subscriptions(customerId),
        this.stripe.invoices(customerId),
      ]);
      const prices = new Set(
        [this.stripe.price('PRO'), this.stripe.price('TEAM')].filter(
          (price) => price !== null,
        ),
      );
      const state = billingSubscription(subscriptions, customerId, prices);
      const rows = billingInvoices(invoices, customerId);
      await this.prisma.$transaction(
        async (tx) => {
          const current = await tx.billingAccount.updateMany({
            where: {
              ...accountLease,
              reconcileUntil: { gt: new Date() },
              organization: { deletionRequestedAt: null },
            },
            data: {
              ...state,
              reconcileLease: null,
              reconcileUntil: null,
              ...(openStripeSubscription(state.subscriptionStatus)
                ? {
                    checkoutAttempt: null,
                    checkoutPriceId: null,
                    checkoutSessionId: null,
                    checkoutExpiresAt: null,
                  }
                : {}),
            },
          });
          if (!current.count) return;
          for (const row of rows) {
            const { id: invoiceId, ...values } = row;
            const updated = await tx.billingInvoice.updateMany({
              where: { id: invoiceId, organizationId },
              data: values,
            });
            if (!updated.count) {
              await tx.billingInvoice.createMany({
                data: [{ id: invoiceId, organizationId, ...values }],
                skipDuplicates: true,
              });
            }
          }
          await tx.billingWebhookEvent.updateMany({
            where: { id, attempts },
            data: { completedAt: new Date() },
          });
        },
        { timeout: 15_000 },
      );
    } catch {
      await this.prisma.$transaction(async (tx) => {
        await tx.billingAccount.updateMany({
          where: accountLease,
          data: { reconcileLease: null, reconcileUntil: null },
        });
        await tx.billingWebhookEvent.updateMany({
          where: { id, attempts, completedAt: null },
          data:
            attempts >= MAX_ATTEMPTS
              ? { failedAt: new Date() }
              : {
                  availableAt: new Date(
                    Date.now() + 1000 * Math.min(600, 5 ** attempts),
                  ),
                },
        });
      });
      this.logger.warn('Billing reconciliation attempt failed', {
        eventId: id,
        attempts,
      });
    }
    return true;
  }
}
