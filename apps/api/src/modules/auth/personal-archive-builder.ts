import { Injectable } from '@nestjs/common';
import { Prisma, StorageProvider } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from '../attachment/managed-object';
import { archiveFile, ARCHIVE_END } from './personal-archive-format';
import {
  personalExportCollections,
  personalExportScope,
} from './personal-export.service';

const PAGE_SIZE = 100;
const MAX_ARCHIVE_BYTES = 4 * 1024 ** 3;
const MAX_ATTACHMENT_BYTES = 100 * 1024 ** 2;

export class ArchiveSizeError extends Error {}

@Injectable()
export class PersonalArchiveBuilder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
  ) {}

  async build(userId: string, directory: string, signal: AbortSignal) {
    const archive = join(directory, 'workspace.tar.gz');
    let length = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        length += chunk.length;
        done(length > MAX_ARCHIVE_BYTES ? new ArchiveSizeError() : null, chunk);
      },
    });
    await pipeline(
      Readable.from(this.entries(userId, directory, signal)),
      createGzip(),
      limit,
      createWriteStream(archive, { flags: 'wx', mode: 0o600 }),
      { signal },
    );
    return { archive, length: (await stat(archive)).size };
  }

  private async *entries(
    userId: string,
    directory: string,
    signal: AbortSignal,
  ) {
    const metadata = join(directory, 'workspace.json');
    const attachmentIds = join(directory, 'attachment-ids');
    const workspaceId = await this.writeMetadata(
      userId,
      metadata,
      attachmentIds,
      signal,
    );
    yield* archiveFile('workspace.json', metadata);

    const fileIndex = join(directory, 'attachments.jsonl');
    const manifest = await open(fileIndex, 'wx', 0o600);
    try {
      const lines = createInterface({
        input: createReadStream(attachmentIds),
        crlfDelay: Infinity,
      });
      for await (const line of lines) {
        signal.throwIfAborted();
        const id = JSON.parse(line) as string;
        const file = await this.approvedFile(userId, workspaceId, id, signal);
        if (file) {
          const archivePath = `files/${createHash('sha256').update(id).digest('hex')}`;
          yield* archiveFile(archivePath, file.bytes);
          await manifest.writeFile(
            `${JSON.stringify({ id, archivePath, originalFileName: file.name })}\n`,
          );
        } else {
          await manifest.writeFile(
            `${JSON.stringify({ id, archivePath: null })}\n`,
          );
        }
      }
      for await (const historical of this.historicalFiles(
        userId,
        workspaceId,
        signal,
      )) {
        const { id, path, size, digest, name, extension, contentId } =
          historical;
        const file = isManagedObject({
          id,
          path,
          contentId,
          extension,
          storageProvider: StorageProvider.CLOUDFLARE_R2,
        })
          ? await this.verifiedBytes(path, size, digest, signal)
          : null;
        const archivePath = file
          ? `files/${createHash('sha256').update(id).digest('hex')}`
          : null;
        if (file && archivePath) yield* archiveFile(archivePath, file);
        await manifest.writeFile(
          `${JSON.stringify({ id, archivePath, originalFileName: name, versionOnly: true })}\n`,
        );
      }
    } finally {
      await manifest.close();
    }
    yield* archiveFile('attachments.jsonl', fileIndex);
    yield ARCHIVE_END;
  }

  private async writeMetadata(
    userId: string,
    metadata: string,
    fileList: string,
    signal: AbortSignal,
  ) {
    const output = await open(metadata, 'wx', 0o600);
    try {
      const attachmentIds = await open(fileList, 'wx', 0o600);
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const { account, workspace } = await personalExportScope(
              tx,
              userId,
            );
            const header = JSON.stringify({
              format: 'cortexa.personal-workspace.v1',
              exportedAt: new Date(),
              account,
              workspace,
            });
            let bytes = Buffer.byteLength(header);
            await output.writeFile(header.slice(0, -1));
            const collections = personalExportCollections(tx, {
              userId,
              workspaceId: workspace.id,
            });
            type Row = Record<string, unknown>;
            const readers: Record<
              string,
              (page: { skip: number; take: number }) => Promise<Row[]>
            > = collections;
            for (const [collection, read] of Object.entries(readers)) {
              await output.writeFile(`,${JSON.stringify(collection)}:[`);
              for (let offset = 0; ; offset += PAGE_SIZE) {
                signal.throwIfAborted();
                const page = await read({ skip: offset, take: PAGE_SIZE });
                const json = page
                  .map((record) => JSON.stringify(record))
                  .join(',');
                bytes += Buffer.byteLength(json);
                if (bytes > MAX_ARCHIVE_BYTES) throw new ArchiveSizeError();
                if (page.length)
                  await output.writeFile((offset ? ',' : '') + json);
                if (collection === 'attachments') {
                  await attachmentIds.writeFile(
                    page.map(({ id }) => JSON.stringify(id) + '\n').join(''),
                  );
                }
                if (page.length < PAGE_SIZE) break;
              }
              await output.writeFile(']');
            }
            await output.writeFile('}');
            return workspace.id;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
            timeout: 180_000,
          },
        );
      } finally {
        await attachmentIds.close();
      }
    } finally {
      await output.close();
    }
  }

  private async approvedFile(
    userId: string,
    workspaceId: string,
    id: string,
    signal: AbortSignal,
  ) {
    const attachment = await this.prisma.attachment.findFirst({
      where: {
        id,
        scanState: 'CLEAN',
        scanDigest: { not: null },
        content: {
          userId,
          workspaceId,
          workspace: { ownerUserId: userId, organizationId: null },
        },
      },
    });
    if (!attachment || !isManagedObject(attachment)) return null;
    const bytes = await this.verifiedBytes(
      attachment.path,
      attachment.size,
      attachment.scanDigest,
      signal,
    );
    return bytes ? { bytes, name: attachment.originalFileName } : null;
  }

  private async *historicalFiles(
    userId: string,
    workspaceId: string,
    signal: AbortSignal,
  ) {
    let cursor = '';
    for (;;) {
      signal.throwIfAborted();
      const rows = await this.prisma.$queryRaw<
        {
          id: string;
          path: string;
          name: string;
          size: number;
          digest: string;
          extension: string;
          contentId: string;
        }[]
      >`
        SELECT DISTINCT ON (file."attachmentId") file."attachmentId" AS id,
          file."storageKey" AS path, file."fileName" AS name, file."size", file."digest",
          file."extension", content."id" AS "contentId"
        FROM "ContentVersionFile" AS file
        JOIN "ContentVersion" AS version ON version."id" = file."versionId"
        JOIN "Content" AS content ON content."id" = version."contentId"
        WHERE content."workspaceId" = ${workspaceId} AND content."userId" = ${userId}
          AND file."attachmentId" > ${cursor} AND file."quarantinedAt" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "Attachment" WHERE "id" = file."attachmentId"
          )
        ORDER BY file."attachmentId", version."versionNumber" DESC
        LIMIT ${PAGE_SIZE}
      `;
      yield* rows;
      if (rows.length < PAGE_SIZE) return;
      cursor = rows[rows.length - 1].id;
    }
  }

  private async verifiedBytes(
    path: string,
    size: number,
    digest: string | null,
    signal: AbortSignal,
  ) {
    const { body, length } = await this.storage.downloadStream(path, signal);
    try {
      if (length !== size || length > MAX_ATTACHMENT_BYTES) return null;
      const chunks: Buffer[] = [];
      let received = 0;
      const hash = createHash('sha256');
      for await (const chunk of body as AsyncIterable<Buffer>) {
        received += chunk.length;
        if (received > length) return null;
        chunks.push(chunk);
        hash.update(chunk);
      }
      if (received !== length || hash.digest('hex') !== digest) return null;
      return Buffer.concat(chunks, received);
    } finally {
      body.destroy();
    }
  }
}
