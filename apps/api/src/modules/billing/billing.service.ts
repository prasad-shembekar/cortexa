import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';
import { lockActiveOrganization } from '../organization/organization-erasure.service';
import { openStripeSubscription } from './billing-subscription';
import { StripeGateway, type PaidPlan } from './stripe-gateway';
import { stripeWebhook } from './stripe-webhook';
import { AiUsageService } from './ai-usage.service';
import {
  activeBillingPlan,
  PAID_PLANS,
  PLAN_LIMITS,
} from './billing-entitlements';
import {
  attachmentQuota,
  attachmentUsage,
} from '../attachment/attachment-quota';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeGateway,
    @Optional() private readonly config?: ConfigService,
    @Optional() private readonly aiUsage?: AiUsageService,
  ) {}

  async overview(userId: string, organizationId: string) {
    const role = await this.membership(this.prisma, userId, organizationId);
    const account = await this.prisma.billingAccount.findUnique({
      where: { organizationId },
      select: {
        customerId: true,
        priceId: true,
        subscriptionStatus: true,
        currentPeriodEnd: true,
        trialEnd: true,
        cancelAtPeriodEnd: true,
        invoices: {
          select: {
            id: true,
            number: true,
            status: true,
            amountDue: true,
            amountPaid: true,
            currency: true,
            issuedAt: true,
          },
          orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
          take: 25,
        },
      },
    });
    const status = account?.subscriptionStatus ?? null;
    const plan = activeBillingPlan(account, {
      PRO: this.stripe.price('PRO'),
      TEAM: this.stripe.price('TEAM'),
    });
    const limits =
      plan === 'FREE' ? attachmentQuota(this.config) : PLAN_LIMITS[plan];
    const usage = await attachmentUsage(
      this.prisma,
      '',
      new Date(),
      organizationId,
    );
    const ai = await this.aiUsage?.overview(organizationId);
    const configured = this.stripe.configured();
    return {
      configured,
      availablePlans: configured
        ? PAID_PLANS.filter((candidate) =>
            Boolean(this.stripe.price(candidate)),
          )
        : [],
      plan,
      status,
      periodEnd: account?.currentPeriodEnd,
      trialEnd: account?.trialEnd,
      cancelAtPeriodEnd: account?.cancelAtPeriodEnd ?? false,
      canManage: role === 'OWNER' && configured,
      canOpenPortal:
        role === 'OWNER' && configured && Boolean(account?.customerId),
      canStartCheckout:
        role === 'OWNER' && configured && !openStripeSubscription(status),
      invoices: account?.invoices ?? [],
      ai,
      usage: {
        ...usage,
        maxBytes: limits.maxBytes,
        jobsPerDay: limits.jobsPerDay,
      },
    };
  }

  async checkout(userId: string, organizationId: string, plan: PaidPlan) {
    const priceId = this.stripe.price(plan);
    if (!priceId || !this.stripe.configured()) {
      throw new ServiceUnavailableException(
        'Checkout is unavailable for this plan.',
      );
    }
    const pending = await this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, organizationId);
      await this.membership(tx, userId, organizationId, true);
      const account = await tx.billingAccount.upsert({
        where: { organizationId },
        create: { organizationId },
        update: {},
      });
      if (openStripeSubscription(account.subscriptionStatus)) {
        throw new ConflictException(
          'Manage the existing subscription in the billing portal.',
        );
      }
      if (
        account.checkoutAttempt &&
        account.checkoutExpiresAt &&
        account.checkoutExpiresAt.getTime() > Date.now()
      ) {
        if (account.checkoutPriceId !== priceId) {
          throw new ConflictException(
            'An earlier checkout is still open. Let it expire before selecting another plan.',
          );
        }
        return {
          attempt: account.checkoutAttempt,
          expiresAt: account.checkoutExpiresAt,
          sessionId: account.checkoutSessionId,
          customerId: account.customerId,
          trialEligible: !account.subscriptionId,
        };
      }
      const attempt = randomUUID();
      const expiresAt = new Date(Date.now() + 32 * 60_000);
      await tx.billingAccount.update({
        where: { organizationId },
        data: {
          checkoutAttempt: attempt,
          checkoutPriceId: priceId,
          checkoutExpiresAt: expiresAt,
          checkoutSessionId: null,
        },
      });
      return {
        attempt,
        expiresAt,
        sessionId: null,
        customerId: account.customerId,
        trialEligible: !account.subscriptionId,
      };
    });
    if (pending.sessionId) {
      const resumed = await this.stripe.existingCheckout(pending.sessionId);
      await this.membership(this.prisma, userId, organizationId, true);
      return { url: resumed.url };
    }
    const customerId =
      pending.customerId ?? (await this.stripe.customer(organizationId));
    const bound = await this.prisma.billingAccount.updateMany({
      where: {
        organizationId,
        checkoutAttempt: pending.attempt,
        OR: [{ customerId: null }, { customerId }],
        organization: {
          deletionRequestedAt: null,
          members: {
            some: { userId, role: 'OWNER', user: { deletedAt: null } },
          },
        },
      },
      data: { customerId },
    });
    if (!bound.count)
      throw new ConflictException('Checkout is no longer available.');
    const session = await this.stripe.checkout({
      organizationId,
      customerId,
      priceId,
      attempt: pending.attempt,
      expiresAt: pending.expiresAt,
      trialEligible: pending.trialEligible,
    });
    const saved = await this.prisma.billingAccount.updateMany({
      where: {
        organizationId,
        checkoutAttempt: pending.attempt,
        customerId,
        organization: {
          deletionRequestedAt: null,
          members: {
            some: { userId, role: 'OWNER', user: { deletedAt: null } },
          },
        },
      },
      data: { checkoutSessionId: session.sessionId },
    });
    if (!saved.count)
      throw new ConflictException('Checkout is no longer available.');
    return { url: session.url };
  }

  async portal(userId: string, organizationId: string) {
    await this.membership(this.prisma, userId, organizationId, true);
    const account = await this.prisma.billingAccount.findUnique({
      where: { organizationId },
      select: { customerId: true },
    });
    if (!account?.customerId)
      throw new ConflictException(
        'Start checkout before opening the billing portal.',
      );
    const url = await this.stripe.portal(account.customerId, organizationId);
    await this.membership(this.prisma, userId, organizationId, true);
    return { url };
  }

  async webhook(raw: Buffer | undefined, signature: string | undefined) {
    const settings = this.stripe.webhookSecret();
    const event = stripeWebhook(raw, signature, settings.secret, settings.live);
    if (event)
      await this.prisma.billingWebhookEvent.createMany({
        data: [event],
        skipDuplicates: true,
      });
    return { received: true };
  }

  private async membership(
    db: Prisma.TransactionClient,
    userId: string,
    organizationId: string,
    ownerOnly = false,
  ) {
    const membership = await db.organizationMember.findFirst({
      where: {
        userId,
        organizationId,
        user: { deletedAt: null },
        organization: { deletionRequestedAt: null },
      },
      select: { role: true },
    });
    if (!membership) throw new NotFoundException('Organization not found.');
    if (
      membership.role !== 'OWNER' &&
      (ownerOnly || membership.role !== 'ADMIN')
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage organization billing.',
      );
    }
    return membership.role;
  }
}
