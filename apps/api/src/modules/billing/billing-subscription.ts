import { stripePriceId, stripeTime } from './stripe-gateway';
import { stripeRecord } from './stripe-webhook';

const STATUS_PRIORITY = new Map([
  ['active', 8],
  ['trialing', 7],
  ['past_due', 6],
  ['unpaid', 5],
  ['paused', 4],
  ['incomplete', 3],
  ['canceled', 2],
  ['incomplete_expired', 1],
]);

export function billingSubscription(
  subscriptions: Record<string, unknown>[],
  customerId: string,
  configuredPrices: ReadonlySet<string>,
) {
  const entries = subscriptions.flatMap((subscription) => {
    if (
      subscription.customer !== customerId ||
      typeof subscription.id !== 'string' ||
      !/^sub_[A-Za-z0-9]{1,120}$/u.test(subscription.id) ||
      typeof subscription.status !== 'string' ||
      !STATUS_PRIORITY.has(subscription.status)
    )
      return [];
    const items = stripeRecord(subscription.items)?.data;
    const item =
      Array.isArray(items) && items.length === 1
        ? stripeRecord(items[0])
        : undefined;
    const price = stripeRecord(item?.price)?.id;
    return [
      {
        subscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
        priceId: stripePriceId(price) && item?.quantity === 1 ? price : null,
        currentPeriodEnd: stripeTime(item?.current_period_end),
        trialEnd: stripeTime(subscription.trial_end),
        cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
        created:
          typeof subscription.created === 'number' ? subscription.created : 0,
      },
    ];
  });
  function score(entry: (typeof entries)[number]) {
    const priority = STATUS_PRIORITY.get(entry.subscriptionStatus) ?? 0;
    return (
      priority * 2 +
      (entry.priceId && configuredPrices.has(entry.priceId) ? 1 : 0)
    );
  }
  entries.sort(
    (left, right) => score(right) - score(left) || right.created - left.created,
  );
  const { created, ...state } = entries[0] ?? {
    subscriptionId: null,
    subscriptionStatus: null,
    priceId: null,
    currentPeriodEnd: null,
    trialEnd: null,
    cancelAtPeriodEnd: false,
    created: 0,
  };
  void created;
  return state;
}

export function openStripeSubscription(status: string | null | undefined) {
  return Boolean(
    status && status !== 'canceled' && status !== 'incomplete_expired',
  );
}

export function billingInvoices(
  invoices: Record<string, unknown>[],
  customerId: string,
) {
  function amount(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= -2_147_483_648 &&
      value <= 2_147_483_647
    );
  }
  return invoices.flatMap((invoice) => {
    const issuedAt = stripeTime(invoice.created);
    if (
      !issuedAt ||
      invoice.customer !== customerId ||
      typeof invoice.id !== 'string' ||
      !/^in_[A-Za-z0-9]{1,120}$/u.test(invoice.id) ||
      typeof invoice.currency !== 'string' ||
      !/^[a-z]{3}$/u.test(invoice.currency) ||
      typeof invoice.status !== 'string' ||
      !['draft', 'open', 'paid', 'uncollectible', 'void'].includes(
        invoice.status,
      ) ||
      !amount(invoice.amount_due) ||
      !amount(invoice.amount_paid)
    )
      return [];
    return [
      {
        id: invoice.id,
        number:
          typeof invoice.number === 'string'
            ? invoice.number.slice(0, 128)
            : null,
        status: invoice.status,
        currency: invoice.currency,
        amountDue: invoice.amount_due,
        amountPaid: invoice.amount_paid,
        issuedAt,
      },
    ];
  });
}
