import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function integrationCredentialKey(value: string | undefined) {
  return value && /^[0-9a-f]{64}$/iu.test(value)
    ? Buffer.from(value, 'hex')
    : null;
}

export function sealIntegrationCredentials(
  key: Buffer,
  binding: string,
  plaintext: string,
) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(binding));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  return [nonce, cipher.getAuthTag(), ciphertext]
    .map((field) => field.toString('base64url'))
    .join('.');
}

export function openIntegrationCredentials(
  key: Buffer,
  binding: string,
  value: string,
  previous?: Buffer | null,
) {
  try {
    return decryptIntegrationCredentials(key, binding, value);
  } catch (failure) {
    if (!previous) throw failure;
    return decryptIntegrationCredentials(previous, binding, value);
  }
}

export function rewrapIntegrationCredentials(
  current: Buffer,
  previous: Buffer | null,
  binding: string,
  value: string,
): string | null {
  try {
    decryptIntegrationCredentials(current, binding, value);
    return null;
  } catch (failure) {
    if (!previous) throw failure;
    return sealIntegrationCredentials(
      current,
      binding,
      decryptIntegrationCredentials(previous, binding, value),
    );
  }
}

function decryptIntegrationCredentials(
  key: Buffer,
  binding: string,
  value: string,
) {
  const fields = value.split('.');
  if (
    fields.length !== 3 ||
    fields.some((field) => !/^[A-Za-z0-9_-]+$/u.test(field))
  ) {
    throw new Error('Invalid encrypted integration data.');
  }
  const [nonce, tag, ciphertext] = fields.map((field) =>
    Buffer.from(field, 'base64url'),
  );
  if (nonce.length !== 12 || tag.length !== 16)
    throw new Error('Invalid encrypted integration data.');
  const decipher = createDecipheriv('aes-256-gcm', key, nonce, {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(binding));
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
}
