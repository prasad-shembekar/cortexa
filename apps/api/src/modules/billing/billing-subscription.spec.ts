import { billingInvoices, billingSubscription } from './billing-subscription';

describe('Stripe billing snapshots', () => {
  const active = {
    id: 'sub_current',
    customer: 'cus_member',
    status: 'active',
    created: 100,
    trial_end: null,
    cancel_at_period_end: true,
    items: {
      data: [
        {
          quantity: 1,
          price: { id: 'price_pro' },
          current_period_end: 1_800_000_000,
        },
      ],
    },
  };

  it('selects the current subscription independent of record order and customer', () => {
    const previous = {
      ...active,
      id: 'sub_old',
      status: 'canceled',
      created: 200,
    };
    const foreign = {
      ...active,
      id: 'sub_other',
      customer: 'cus_outsider',
      created: 300,
    };
    for (const invoices of [
      [previous, active, foreign],
      [foreign, active, previous],
    ]) {
      expect(
        billingSubscription(invoices, 'cus_member', new Set(['price_pro'])),
      ).toMatchObject({
        subscriptionId: 'sub_current',
        subscriptionStatus: 'active',
        priceId: 'price_pro',
        currentPeriodEnd: new Date(1_800_000_000_000),
        cancelAtPeriodEnd: true,
      });
    }
  });

  it('rejects malformed prices and foreign invoice data', () => {
    const malformed = {
      ...active,
      items: { data: [{ quantity: 3, price: { id: 'price_pro' } }] },
    };
    expect(
      billingSubscription([malformed], 'cus_member', new Set(['price_pro']))
        .priceId,
    ).toBeNull();
    expect(
      billingInvoices(
        [{ id: 'in_foreign', customer: 'cus_other' }],
        'cus_member',
      ),
    ).toEqual([]);
  });
});
