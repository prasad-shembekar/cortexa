import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const KEY_SYNTAX = /^cxk_([A-Fa-f0-9]{32})_([A-Za-z0-9_-]{43})$/u;

function digest(id: string, secret: string) {
  return createHash('sha256')
    .update(`cortexa:workspace-api-key:${id}:${secret}`)
    .digest('hex');
}

export function createWorkspaceApiSecret() {
  const id = randomBytes(16).toString('hex');
  const secret = randomBytes(32).toString('base64url');
  return { id, digest: digest(id, secret), value: `cxk_${id}_${secret}` };
}

export function parseWorkspaceApiSecret(value: unknown) {
  if (typeof value !== 'string' || value.length !== 80) return null;
  const match = KEY_SYNTAX.exec(value);
  if (!match) return null;
  const [, id, secret] = match;
  return { id, digest: digest(id, secret) };
}

export function verifyWorkspaceApiDigest(candidate: string, stored: string) {
  if (!/^[a-f0-9]{64}$/u.test(stored) || !/^[a-f0-9]{64}$/u.test(candidate))
    return false;
  return timingSafeEqual(
    Buffer.from(candidate, 'hex'),
    Buffer.from(stored, 'hex'),
  );
}
