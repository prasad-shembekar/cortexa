import { createHash, createHmac } from 'node:crypto';
import type { AccountActionPurpose } from '@prisma/client';

export function accountActionToken(
  id: string,
  purpose: AccountActionPurpose,
  key: string,
) {
  return createHmac('sha256', Buffer.from(key, 'hex'))
    .update(`cortexa/account-action/v1/${purpose}/${id}`)
    .digest('hex');
}

export function accountActionHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
