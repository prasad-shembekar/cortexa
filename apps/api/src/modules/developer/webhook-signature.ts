import { createHmac } from 'node:crypto';

export function webhookSignature(
  secret: string,
  deliveryId: string,
  body: string,
  now = Date.now(),
) {
  const timestamp = Math.floor(now / 1000).toString();
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${deliveryId}.${body}`)
    .digest('hex');
  return {
    'X-Cortexa-Timestamp': timestamp,
    'X-Cortexa-Delivery': deliveryId,
    'X-Cortexa-Signature': `v1=${signature}`,
  };
}
