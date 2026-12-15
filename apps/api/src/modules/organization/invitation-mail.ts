import { createHmac } from 'node:crypto';

export function invitationMailToken(invitationId: string, key: string) {
  return createHmac('sha256', Buffer.from(key, 'hex'))
    .update('cortexa/invitation/v1/' + invitationId)
    .digest('hex');
}
