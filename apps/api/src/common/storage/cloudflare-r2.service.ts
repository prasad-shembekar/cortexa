import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { StorageService } from './storage.interface';

@Injectable()
export class CloudflareR2Service implements StorageService {
  private readonly client: S3Client;

  private readonly bucket: string;

  constructor(private readonly configService: ConfigService) {
    this.bucket = this.configService.getOrThrow<string>('R2_BUCKET_NAME');

    this.client = new S3Client({
      region: 'auto',

      endpoint: this.configService.getOrThrow<string>('R2_ENDPOINT'),

      credentials: {
        accessKeyId: this.configService.getOrThrow<string>('R2_ACCESS_KEY_ID'),
        secretAccessKey: this.configService.getOrThrow<string>(
          'R2_SECRET_ACCESS_KEY',
        ),
      },
    });
  }

  async upload(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );

    return key;
  }

  async download(key: string): Promise<Buffer> {\n    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));\n    if (!response.Body) throw new Error('Object storage returned an empty response body.');\n    return Buffer.from(await response.Body.transformToByteArray());\n  }\n\n  async download(key: string): Promise<Buffer> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!response.Body) throw new Error('Object storage returned an empty response body.');
    return Buffer.from(await response.Body.transformToByteArray());
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  getPublicUrl(key: string): string {
    return `${this.configService.getOrThrow<string>(
      'R2_ENDPOINT',
    )}/${this.bucket}/${key}`;
  }
}
