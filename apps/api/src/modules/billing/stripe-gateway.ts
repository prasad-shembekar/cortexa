import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { stripeCustomerId, stripeRecord } from './stripe-webhook';

export const BILLING_PRICE_IDS = {
  PRO: 'BILLING_STRIPE_PRO_PRICE_ID',
  TEAM: 'BILLING_STRIPE_TEAM_PRICE_ID',
} as const;

export type PaidPlan = keyof typeof BILLING_PRICE_IDS;
type BillingInterval = 'day' | 'week' | 'month' | 'year';
type PublicPrice = {
  currency: string;
  amount: number;
  decimals: number;
  interval: BillingInterval;
  count: number;
};

const STRIPE_API = 'https://api.stripe.com/v1/';
const STRIPE_VERSION = '2025-04-30.basil';
const PRICE_ID = /^price_[A-Za-z0-9]{1,120}$/u;
const SESSION_ID = /^cs_(?:test|live)_[A-Za-z0-9]{1,120}$/u;
const ZERO_DECIMAL_CURRENCIES = new Set(
  'bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf'.split(' '),
);

function isInterval(value: unknown): value is BillingInterval {
  return (
    value === 'day' || value === 'week' || value === 'month' || value === 'year'
  );
}

export function stripePriceId(value: unknown): value is string {
  return typeof value === 'string' && PRICE_ID.test(value);
}

export function stripeTime(value: unknown): Date | null {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 4_102_444_800
    ? new Date(value * 1000)
    : null;
}

function stripeUrl(value: unknown, host: string): string {
  try {
    if (typeof value !== 'string' || value.length > 2_000)
      throw new Error('Invalid URL');
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== host ||
      url.port ||
      url.username ||
      url.password
    ) {
      throw new Error('Invalid URL');
    }
    return url.href;
  } catch {
    throw new ServiceUnavailableException(
      'Stripe returned an invalid billing redirect.',
    );
  }
}

@Injectable()
export class StripeGateway {
  private priceCache?: {
    expiresAt: number;
    result: Promise<Record<PaidPlan, PublicPrice | null>>;
  };
  constructor(private readonly config: ConfigService) {}

  configured() {
    return Boolean(
      this.config.get<string>('BILLING_STRIPE_SECRET_KEY') &&
      this.config.get<string>('BILLING_STRIPE_WEBHOOK_SECRET') &&
      this.price('PRO') &&
      this.config.get<string>('BILLING_APP_ORIGIN'),
    );
  }

  price(plan: PaidPlan) {
    const priceId = this.config.get<string>(BILLING_PRICE_IDS[plan]);
    return stripePriceId(priceId) ? priceId : null;
  }

  publicPrices() {
    if (this.priceCache && this.priceCache.expiresAt > Date.now())
      return this.priceCache.result;
    const result = Promise.all(
      (['PRO', 'TEAM'] as const).map((plan) =>
        this.readPublicPrice(plan).catch(() => null),
      ),
    ).then(([PRO, TEAM]) => ({ PRO, TEAM }));
    this.priceCache = { expiresAt: Date.now() + 60_000, result };
    return result;
  }

  private async readPublicPrice(plan: PaidPlan): Promise<PublicPrice | null> {
    const id = this.price(plan);
    if (!id || !this.configured()) return null;
    const price = await this.request(`prices/${id}`);
    const recurring = stripeRecord(price.recurring);
    const amount = price.unit_amount;
    const currency = price.currency;
    const interval = recurring?.interval;
    const count = recurring?.interval_count;
    if (
      price.id !== id ||
      price.active !== true ||
      price.billing_scheme !== 'per_unit' ||
      recurring?.usage_type !== 'licensed' ||
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      typeof currency !== 'string' ||
      !/^[a-z]{3}$/.test(currency) ||
      !isInterval(interval) ||
      typeof count !== 'number' ||
      !Number.isSafeInteger(count) ||
      count < 1
    )
      return null;
    return {
      amount,
      currency,
      decimals: ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2,
      interval,
      count,
    };
  }

  webhookSecret() {
    const key = this.config.get<string>('BILLING_STRIPE_SECRET_KEY');
    const secret = this.config.get<string>('BILLING_STRIPE_WEBHOOK_SECRET');
    if (!key || !secret || !this.configured())
      throw new ServiceUnavailableException(
        'Organization billing is unavailable.',
      );
    return { secret, live: /^(?:sk|rk)_live_/u.test(key) };
  }

  async customer(organizationId: string) {
    const reply = await this.request(
      'customers',
      {
        'metadata[cortexa_organization_id]': organizationId,
      },
      `cortexa-org-${organizationId}`,
    );
    if (!stripeCustomerId(reply.id))
      throw new ServiceUnavailableException(
        'Stripe could not create a billing customer.',
      );
    return reply.id;
  }

  async checkout(input: {
    organizationId: string;
    customerId: string;
    priceId: string;
    attempt: string;
    expiresAt: Date;
    trialEligible: boolean;
  }) {
    const returnUrl = this.returnUrl(input.organizationId);
    const trialDays = input.trialEligible
      ? this.config.get<number>('BILLING_TRIAL_DAYS', 0)
      : 0;
    const params = {
      mode: 'subscription',
      customer: input.customerId,
      client_reference_id: input.organizationId,
      'line_items[0][price]': input.priceId,
      'line_items[0][quantity]': '1',
      'subscription_data[metadata][cortexa_organization_id]':
        input.organizationId,
      success_url: returnUrl,
      cancel_url: returnUrl,
      expires_at: String(Math.floor(input.expiresAt.getTime() / 1000)),
      ...(trialDays
        ? { 'subscription_data[trial_period_days]': String(trialDays) }
        : {}),
    };
    const result = await this.request(
      'checkout/sessions',
      params,
      `cortexa-checkout-${input.attempt}`,
    );
    return this.openCheckout(result);
  }

  async existingCheckout(sessionId: string) {
    if (!SESSION_ID.test(sessionId))
      throw new ServiceUnavailableException(
        'Stored billing session is invalid.',
      );
    return this.openCheckout(
      await this.request(`checkout/sessions/${sessionId}`),
    );
  }

  async portal(customerId: string, organizationId: string) {
    const result = await this.request('billing_portal/sessions', {
      customer: customerId,
      return_url: this.returnUrl(organizationId),
      ...(this.config.get<string>('BILLING_STRIPE_PORTAL_CONFIGURATION')
        ? {
            configuration: this.config.getOrThrow<string>(
              'BILLING_STRIPE_PORTAL_CONFIGURATION',
            ),
          }
        : {}),
    });
    return stripeUrl(result.url, 'billing.stripe.com');
  }

  subscriptions(customerId: string) {
    return this.page('subscriptions', customerId, {
      status: 'all',
      limit: '20',
    });
  }

  invoices(customerId: string) {
    return this.page('invoices', customerId, { limit: '25' });
  }

  private async page(
    path: string,
    customerId: string,
    query: Record<string, string>,
  ) {
    const search = new URLSearchParams({ ...query, customer: customerId });
    const reply = await this.request(`${path}?${search}`);
    if (!Array.isArray(reply.data))
      throw new ServiceUnavailableException(
        'Stripe returned invalid billing records.',
      );
    return (reply.data as unknown[])
      .map(stripeRecord)
      .filter((record) => record !== undefined);
  }

  private openCheckout(result: Record<string, unknown>) {
    if (
      typeof result.id !== 'string' ||
      !SESSION_ID.test(result.id) ||
      result.status !== 'open'
    ) {
      throw new ServiceUnavailableException(
        'Checkout is closed. Wait for billing to synchronize.',
      );
    }
    return {
      sessionId: result.id,
      url: stripeUrl(result.url, 'checkout.stripe.com'),
    };
  }

  private returnUrl(organizationId: string) {
    try {
      const origin = new URL(
        this.config.getOrThrow<string>('BILLING_APP_ORIGIN'),
      );
      if (
        origin.username ||
        origin.password ||
        origin.search ||
        origin.hash ||
        (origin.protocol !== 'https:' &&
          !(
            this.config.get<string>('NODE_ENV') !== 'production' &&
            origin.protocol === 'http:' &&
            ['localhost', '127.0.0.1'].includes(origin.hostname)
          ))
      )
        throw new Error('Invalid origin');
      const url = new URL('/organizations', origin);
      url.searchParams.set('billing', organizationId);
      return url.href;
    } catch {
      throw new ServiceUnavailableException(
        'Billing return address is unavailable.',
      );
    }
  }

  private async request(
    path: string,
    data?: Record<string, string>,
    idempotency?: string,
  ) {
    const secret = this.config.get<string>('BILLING_STRIPE_SECRET_KEY');
    if (!secret || !this.configured())
      throw new ServiceUnavailableException(
        'Organization billing is unavailable.',
      );
    try {
      const response = await fetch(new URL(path, STRIPE_API), {
        method: data ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Stripe-Version': STRIPE_VERSION,
          ...(data
            ? { 'Content-Type': 'application/x-www-form-urlencoded' }
            : {}),
          ...(idempotency ? { 'Idempotency-Key': idempotency } : {}),
        },
        body: data ? new URLSearchParams(data) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('Stripe request failed');
      const body = stripeRecord(await response.json());
      if (!body) throw new Error('Stripe response is invalid');
      return body;
    } catch {
      throw new ServiceUnavailableException(
        'Stripe billing is temporarily unavailable.',
      );
    }
  }
}
