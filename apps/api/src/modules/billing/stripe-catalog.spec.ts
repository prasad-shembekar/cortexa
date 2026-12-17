import { ConfigService } from '@nestjs/config';
import { StripeGateway } from './stripe-gateway';

describe('public Stripe price catalog', () => {
  it('returns current licensed recurring prices without exposing provider identifiers', async () => {
    const stripe = new StripeGateway(
      new ConfigService({
        BILLING_STRIPE_SECRET_KEY: 'sk_test_fixture',
        BILLING_STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
        BILLING_STRIPE_PRO_PRICE_ID: 'price_FixturePro',
        BILLING_STRIPE_TEAM_PRICE_ID: 'price_FixtureTeam',
        BILLING_APP_ORIGIN: 'https://cortexa.example.test',
      }),
    );
    const api = jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const id = new URL(input instanceof Request ? input.url : input).pathname
        .split('/')
        .at(-1);
      return Promise.resolve(
        Response.json({
          id,
          active: id === 'price_FixturePro',
          billing_scheme: 'per_unit',
          currency: 'jpy',
          unit_amount: 2500,
          recurring: {
            interval: 'month',
            interval_count: 1,
            usage_type: 'licensed',
          },
          metadata: { private: 'fixture' },
        }),
      );
    });
    try {
      await expect(stripe.publicPrices()).resolves.toEqual({
        PRO: {
          currency: 'jpy',
          decimals: 0,
          amount: 2500,
          interval: 'month',
          count: 1,
        },
        TEAM: null,
      });
      await stripe.publicPrices();
      expect(api).toHaveBeenCalledTimes(2);
      expect(api.mock.calls[0][0]).toEqual(
        new URL('https://api.stripe.com/v1/prices/price_FixturePro'),
      );
    } finally {
      api.mockRestore();
    }
  });
});
