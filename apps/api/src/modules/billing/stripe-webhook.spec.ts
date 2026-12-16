import { createHmac } from 'node:crypto';
import { stripeWebhook } from './stripe-webhook';

describe('Stripe raw webhook authentication', () => {
  const secret = 'whsec_fixture';
  const now = Date.UTC(2026, 11, 17);
  const raw = Buffer.from(
    JSON.stringify({
      id: 'evt_invoice_paid',
      object: 'event',
      livemode: false,
      type: 'invoice.paid',
      data: { object: { customer: 'cus_atlas' } },
    }),
  );
  function sign(bytes: Buffer, timestamp = now / 1000) {
    const digest = createHmac('sha256', secret)
      .update(`${timestamp}.`)
      .update(bytes)
      .digest('hex');
    return `t=${timestamp},v1=${'a'.repeat(64)},v1=${digest}`;
  }

  it('accepts a matching signature and reduces the event to processing metadata', () => {
    expect(stripeWebhook(raw, sign(raw), secret, false, now)).toEqual({
      id: 'evt_invoice_paid',
      customerId: 'cus_atlas',
      type: 'invoice.paid',
    });
  });

  it('rejects modified raw bytes, expired signatures and live/test crossover', () => {
    expect(() =>
      stripeWebhook(
        Buffer.concat([raw, Buffer.from(' ')]),
        sign(raw),
        secret,
        false,
        now,
      ),
    ).toThrow('signature');
    expect(() =>
      stripeWebhook(raw, sign(raw, now / 1000 - 301), secret, false, now),
    ).toThrow('timestamp');
    expect(() => stripeWebhook(raw, sign(raw), secret, true, now)).toThrow(
      'event',
    );
  });
});
