import { createHash } from 'node:crypto';
import type { CloudflareR2Service } from './cloudflare-r2.service';

export async function readVerifiedObject(
  storage: CloudflareR2Service,
  key: string,
  size: number,
  digest: string | null,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Buffer | null> {
  if (!digest || size < 1 || size > maxBytes) return null;
  const { body, length } = await storage.downloadStream(key, signal);
  try {
    if (length !== size) return null;
    const chunks: Buffer[] = [];
    let received = 0;
    const hash = createHash('sha256');
    for await (const chunk of body as AsyncIterable<Buffer>) {
      received += chunk.length;
      if (received > size) return null;
      chunks.push(chunk);
      hash.update(chunk);
    }
    return received === size && hash.digest('hex') === digest
      ? Buffer.concat(chunks, received)
      : null;
  } finally {
    body.destroy();
  }
}
