import type { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { BILLING_PRICE_IDS, type PaidPlan } from './stripe-gateway';

export type BillingPlan = 'FREE' | PaidPlan;
export const PAID_PLANS = ['PRO', 'TEAM'] as const;
export const PLAN_LIMITS = {
  PRO: {
    maxBytes: 50 * 1024 ** 3,
    jobsPerDay: 2000,
    researchRunsPerDay: 100,
    aiTokensPerDay: 1_000_000,
  },
  TEAM: {
    maxBytes: 250 * 1024 ** 3,
    jobsPerDay: 10_000,
    researchRunsPerDay: 300,
    aiTokensPerDay: 5_000_000,
  },
} as const;

interface SubscriptionState {
  priceId: string | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: Date | null;
}

export function activeBillingPlan(
  state: SubscriptionState | null | undefined,
  prices: Partial<Record<PaidPlan, string | null | undefined>>,
  now = new Date(),
): BillingPlan {
  if (
    !state?.priceId ||
    !state.currentPeriodEnd ||
    state.currentPeriodEnd <= now ||
    (state.subscriptionStatus !== 'active' &&
      state.subscriptionStatus !== 'trialing')
  )
    return 'FREE';
  return PAID_PLANS.find((plan) => prices[plan] === state.priceId) ?? 'FREE';
}

export function billingPrices(config?: ConfigService) {
  return {
    PRO: config?.get<string>(BILLING_PRICE_IDS.PRO),
    TEAM: config?.get<string>(BILLING_PRICE_IDS.TEAM),
  };
}

export async function organizationPlan(
  db: Prisma.TransactionClient,
  organizationId: string | null,
  prices?: ReturnType<typeof billingPrices>,
) {
  if (!organizationId || !prices?.PRO) return 'FREE' as const;
  const account = await db.billingAccount.findUnique({
    where: { organizationId },
    select: { priceId: true, subscriptionStatus: true, currentPeriodEnd: true },
  });
  return activeBillingPlan(account, prices);
}
