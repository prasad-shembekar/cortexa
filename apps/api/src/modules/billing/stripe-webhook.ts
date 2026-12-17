import { BadRequestException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_EVENT_BYTES = 128 * 1024;
const MAX_SIGNATURE_AGE_SECONDS = 300;
const STRIPE_EVENT_ID = /^evt_[A-Za-z0-9_]{1,120}$/u;
const STRIPE_CUSTOMER_ID = /^cus_[A-Za-z0-9]{1,120}$/u;
const SUBSCRIPTION_EVENTS = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.finalized',
]);

export function stripeCustomerId(value: unknown): value is string {
  return typeof value === 'string' && STRIPE_CUSTOMER_ID.test(value);
}

export function stripeRecord(
  value: unknown,
): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

export function stripeWebhook(
  raw: Buffer | undefined,
  signature: string | undefined,
  secret: string,
  live: boolean,
  now = Date.now(),
) {
  if (
    !raw?.length ||
    raw.length > MAX_EVENT_BYTES ||
    !signature ||
    signature.length > 4096
  ) {
    throw new BadRequestException('Invalid payment webhook.');
  }
  const parts = signature.split(',').map((part) => part.trim().split('=', 2));
  const timestamps = parts
    .filter(([key]) => key === 't')
    .map(([, value]) => value);
  const [timestamp] = timestamps;
  if (
    timestamps.length !== 1 ||
    !/^\d{1,12}$/u.test(timestamp ?? '') ||
    Math.abs(now / 1000 - Number(timestamp)) > MAX_SIGNATURE_AGE_SECONDS
  ) {
    throw new BadRequestException('Invalid payment webhook timestamp.');
  }
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(raw)
    .digest();
  const valid = parts.some(
    ([key, value]) =>
      key === 'v1' &&
      /^[a-f\d]{64}$/iu.test(value ?? '') &&
      timingSafeEqual(expected, Buffer.from(value, 'hex')),
  );
  if (!valid)
    throw new BadRequestException('Invalid payment webhook signature.');

  let event: Record<string, unknown> | undefined;
  try {
    event = stripeRecord(JSON.parse(raw.toString('utf8')));
  } catch {
    throw new BadRequestException('Invalid payment webhook payload.');
  }
  if (
    !event ||
    typeof event.id !== 'string' ||
    !STRIPE_EVENT_ID.test(event.id) ||
    typeof event.type !== 'string' ||
    event.livemode !== live ||
    event.object !== 'event' ||
    event.account != null ||
    event.context != null
  ) {
    throw new BadRequestException('Invalid payment webhook event.');
  }
  if (!SUBSCRIPTION_EVENTS.has(event.type)) return null;
  const customer = stripeRecord(stripeRecord(event.data)?.object)?.customer;
  if (!stripeCustomerId(customer))
    throw new BadRequestException('Invalid payment webhook customer.');
  return { id: event.id, customerId: customer, type: event.type };
}
