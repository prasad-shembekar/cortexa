import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { Queue, QueueEvents, Worker } from 'bullmq';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { CloudflareR2Service } from '../src/common/storage/cloudflare-r2.service';

const redisUrl = process.env.TEST_REDIS_URL;
const s3Endpoint = process.env.TEST_S3_ENDPOINT;

(redisUrl ? describe : describe.skip)('real Redis worker connection', () => {
  it('delivers a queued job from a separate worker and preserves deduplication', async () => {
    const connection = new Redis(redisUrl!, { maxRetriesPerRequest: null });
    const name = `cortexa-ci-${randomUUID()}`;
    const queue = new Queue<{ message: string }>(name, { connection });
    const events = new QueueEvents(name, { connection });
    const handler = jest.fn(async (message: string) =>
      Promise.resolve(message.toUpperCase()),
    );
    const worker = new Worker<{ message: string }, string>(
      name,
      (job) => handler(job.data.message),
      {
        connection,
        autorun: false,
      },
    );
    try {
      await events.waitUntilReady();
      const first = await queue.add(
        'dispatch',
        { message: 'fixture' },
        { jobId: 'one' },
      );
      await queue.add('dispatch', { message: 'repeat' }, { jobId: 'one' });
      void worker.run();
      await expect(first.waitUntilFinished(events, 8_000)).resolves.toBe(
        'FIXTURE',
      );
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      await worker.close();
      await events.close();
      await queue.obliterate({ force: true });
      await queue.close();
      connection.disconnect();
    }
  }, 20_000);
});

(s3Endpoint ? describe : describe.skip)(
  'S3-compatible storage HTTP integration',
  () => {
    it('streams approved bytes through the storage adapter and deletes the private object', async () => {
      const bucket = 'cortexa-storage-' + randomUUID();
      const credentials = {
        accessKeyId: 'fixture',
        secretAccessKey: 'fixture-secret',
      };
      const client = new S3Client({
        endpoint: s3Endpoint,
        region: 'us-east-1',
        forcePathStyle: true,
        credentials,
      });
      try {
        await client.send(new CreateBucketCommand({ Bucket: bucket }));
        const storage = new CloudflareR2Service(
          new ConfigService({
            R2_ENDPOINT: s3Endpoint,
            R2_BUCKET_NAME: bucket,
            R2_ACCESS_KEY_ID: credentials.accessKeyId,
            R2_SECRET_ACCESS_KEY: credentials.secretAccessKey,
          }),
        );
        const bytes = Buffer.from('Private attachment bytes');
        const key = 'attachments/fixture/source.txt';
        const signal = AbortSignal.timeout(5_000);
        await storage.uploadStream(
          key,
          Readable.from([bytes]),
          bytes.length,
          'text/plain',
          signal,
        );
        const object = await storage.downloadStream(key, signal);
        const received: Buffer[] = [];
        for await (const chunk of object.body as AsyncIterable<Buffer>)
          received.push(chunk);
        expect(Buffer.concat(received)).toEqual(bytes);
        expect(object.length).toBe(bytes.length);
        await storage.delete(key);
        await expect(storage.downloadStream(key)).rejects.toMatchObject({
          $metadata: { httpStatusCode: 404 },
        });
      } finally {
        client.destroy();
      }
    }, 20_000);
  },
);
