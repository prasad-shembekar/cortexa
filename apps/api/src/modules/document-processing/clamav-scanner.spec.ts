import { ConfigService } from '@nestjs/config';
import { createServer } from 'node:net';
import { ClamAvScanner } from './clamav-scanner';

describe('ClamAvScanner daemon contract', () => {
  const bytes = Buffer.from('Cortexa scan test fixture');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(bytes.length);
  const expected = Buffer.concat([
    Buffer.from('zINSTREAM\0'),
    length,
    bytes,
    Buffer.alloc(4),
  ]);

  async function scanWithReply(reply: string) {
    let received = Buffer.alloc(0);
    const server = createServer((socket) => {
      socket.on('data', (data: Buffer) => {
        received = Buffer.concat([received, data]);
        if (received.length >= expected.length) socket.end(reply);
      });
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    try {
      const address = server.address();
      if (typeof address === 'string' || !address)
        throw new Error('TCP fixture server did not bind');
      const scanner = new ClamAvScanner(
        new ConfigService({
          CLAMAV_HOST: '127.0.0.1',
          CLAMAV_PORT: address.port,
        }),
      );
      const result = await scanner.scan(bytes);
      expect(received).toEqual(expected);
      return result;
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  }

  it('accepts only a framed clean verdict', async () => {
    await expect(scanWithReply('stream: OK\0')).resolves.toBe('CLEAN');
    await expect(scanWithReply('stream: OK')).rejects.toThrow('valid verdict');
  });

  it('quarantines positive detections and treats scan failures as errors', async () => {
    await expect(
      scanWithReply('stream: Fixture-Detection FOUND\0'),
    ).resolves.toBe('QUARANTINED');
    await expect(
      scanWithReply('INSTREAM size limit exceeded. ERROR\0'),
    ).rejects.toThrow('valid verdict');
    await expect(
      new ClamAvScanner(new ConfigService()).scan(bytes),
    ).rejects.toThrow('not configured');
  });
});
