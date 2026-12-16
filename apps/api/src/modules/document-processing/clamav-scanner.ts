import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createConnection } from 'node:net';

const CHUNK_BYTES = 64 * 1024;
const RESPONSE_LIMIT = 4096;

@Injectable()
export class ClamAvScanner {
  constructor(private readonly config: ConfigService) {}

  async scan(bytes: Buffer): Promise<'CLEAN' | 'QUARANTINED'> {
    const host = this.config.get<string>('CLAMAV_HOST');
    if (!host) throw new Error('Malware scanning is not configured.');
    const port = this.config.get<number>('CLAMAV_PORT', 3310);
    const timeoutMs = this.config.get<number>('CLAMAV_TIMEOUT_MS', 30_000);
    return new Promise((resolve, reject) => {
      const socket = createConnection({ host, port });
      let settled = false;
      let reply = Buffer.alloc(0);
      const finish = (verdict?: 'CLEAN' | 'QUARANTINED') => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (verdict) resolve(verdict);
        else
          reject(new Error('Malware scanner did not return a valid verdict.'));
      };
      const timer = setTimeout(finish, timeoutMs);
      socket.once('error', () => finish());
      socket.once('close', () => finish());
      socket.on('data', (data: Buffer) => {
        if (reply.length + data.length > RESPONSE_LIMIT) return finish();
        reply = Buffer.concat([reply, data]);
        const end = reply.indexOf(0);
        if (end < 0) return;
        const verdict = reply.subarray(0, end).toString('utf8');
        if (verdict === 'stream: OK') finish('CLEAN');
        else if (/^stream: .+ FOUND$/.test(verdict)) finish('QUARANTINED');
        else finish();
      });
      socket.once('connect', () => {
        const send = (chunk: Buffer) =>
          new Promise<void>((done, fail) => {
            socket.write(chunk, (error) => (error ? fail(error) : done()));
          });
        void (async () => {
          await send(Buffer.from('zINSTREAM\0'));
          for (
            let offset = 0;
            !settled && offset < bytes.length;
            offset += CHUNK_BYTES
          ) {
            const chunk = bytes.subarray(offset, offset + CHUNK_BYTES);
            const size = Buffer.alloc(4);
            size.writeUInt32BE(chunk.length);
            await send(size);
            if (!settled) await send(chunk);
          }
          if (!settled) await send(Buffer.alloc(4));
        })().catch(() => finish());
      });
    });
  }
}
