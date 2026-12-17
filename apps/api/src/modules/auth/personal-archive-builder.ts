import { Injectable } from '@nestjs/common';
import { Prisma, StorageProvider } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { readVerifiedObject } from '../../common/storage/verified-object';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from '../attachment/managed-object';
import { requireArchiveAdmin } from './archive-authorization';
import { archiveFile, ARCHIVE_END } from './personal-archive-format';
import {
  personalExportCollections,
  personalExportScope,
} from './personal-export.service';

const PAGE_SIZE = 100;
const MAX_ARCHIVE_BYTES = 4 * 1024 ** 3;
const MAX_ATTACHMENT_BYTES = 100 * 1024 ** 2;
const MAX_ORGANIZATION_WORKSPACES = 1_000;

function archiveSizeLimit() {
  let length = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      length += chunk.length;
      done(length > MAX_ARCHIVE_BYTES ? new ArchiveSizeError() : null, chunk);
    },
  });
}

type ArchiveScope = {
  userId: string;
  team?: { organizationId: string; workspaceId: string };
};

export class ArchiveSizeError extends Error {}

@Injectable()
export class PersonalArchiveBuilder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
  ) {}

  async build(
    userId: string,
    directory: string,
    signal: AbortSignal,
    organizationId?: string,
  ) {
    const archive = join(directory, 'workspace.tar.gz');
    await pipeline(
      Readable.from(this.entries(userId, directory, signal, organizationId)),
      archiveSizeLimit(),
      createGzip(),
      archiveSizeLimit(),
      createWriteStream(archive, { flags: 'wx', mode: 0o600 }),
      { signal },
    );
    return { archive, length: (await stat(archive)).size };
  }

  private async *entries(
    userId: string,
    directory: string,
    signal: AbortSignal,
    organizationId?: string,
  ) {
    if (organizationId) {
      await requireArchiveAdmin(this.prisma, userId, organizationId);
      const organization = await this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId, deletionRequestedAt: null },
        select: {
          id: true,
          name: true,
          description: true,
          workspaces: {
            orderBy: { id: 'asc' },
            take: MAX_ORGANIZATION_WORKSPACES + 1,
            select: { id: true, name: true },
          },
        },
      });
      if (organization.workspaces.length > MAX_ORGANIZATION_WORKSPACES)
        throw new ArchiveSizeError();
      const workspaces = organization.workspaces.map((workspace, index) => ({
        ...workspace,
        directory: `workspaces/${index + 1}`,
      }));
      yield* archiveFile(
        'organization.json',
        Buffer.from(
          JSON.stringify({
            format: 'cortexa.organization.v1',
            exportedAt: new Date(),
            organization: {
              id: organization.id,
              name: organization.name,
              description: organization.description,
            },
            workspaces,
          }),
        ),
      );
      for (const workspace of workspaces) {
        signal.throwIfAborted();
        const staging = join(directory, workspace.directory);
        await mkdir(staging, { recursive: true, mode: 0o700 });
        yield* this.workspaceEntries(
          { userId, team: { organizationId, workspaceId: workspace.id } },
          staging,
          signal,
          workspace.directory + '/',
        );
      }
    } else {
      yield* this.workspaceEntries({ userId }, directory, signal);
    }
    yield ARCHIVE_END;
  }

  private async *workspaceEntries(
    scope: ArchiveScope,
    directory: string,
    signal: AbortSignal,
    prefix = '',
  ) {
    const metadata = join(directory, 'workspace.json');
    const attachmentIds = join(directory, 'attachment-ids');
    const workspaceId = await this.writeMetadata(
      scope,
      metadata,
      attachmentIds,
      signal,
    );
    yield* archiveFile(prefix + 'workspace.json', metadata);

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
        const file = await this.approvedFile(scope, workspaceId, id, signal);
        if (file) {
          const archivePath = `files/${createHash('sha256').update(id).digest('hex')}`;
          yield* archiveFile(prefix + archivePath, file.bytes);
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
        scope,
        workspaceId,
        signal,
      )) {
        const { id, path, size, digest, name, extension, contentId, mimeType } =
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
        if (file && archivePath) yield* archiveFile(prefix + archivePath, file);
        await manifest.writeFile(
          `${JSON.stringify({ id, archivePath, originalFileName: name, contentId, mimeType, size, versionOnly: true })}\n`,
        );
      }
    } finally {
      await manifest.close();
    }
    yield* archiveFile(prefix + 'attachments.jsonl', fileIndex);
  }

  private async writeMetadata(
    scope: ArchiveScope,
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
            const { userId, team } = scope;
            const { account, workspace } = team
              ? await this.organizationExportScope(tx, userId, team)
              : await personalExportScope(tx, userId);
            const header = JSON.stringify({
              format: team
                ? 'cortexa.team-workspace.v1'
                : 'cortexa.personal-workspace.v1',
              exportedAt: new Date(),
              account,
              workspace,
            });
            let bytes = Buffer.byteLength(header);
            await output.writeFile(header.slice(0, -1));
            const collections = personalExportCollections(tx, {
              userId: team ? undefined : userId,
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

  private async organizationExportScope(
    tx: Prisma.TransactionClient,
    userId: string,
    team: NonNullable<ArchiveScope['team']>,
  ) {
    await requireArchiveAdmin(tx, userId, team.organizationId);
    const workspace = await tx.workspace.findUniqueOrThrow({
      where: { id: team.workspaceId, organizationId: team.organizationId },
      select: { id: true, name: true, description: true, createdAt: true },
    });
    return { account: undefined, workspace };
  }

  private async approvedFile(
    { userId, team }: ArchiveScope,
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
          workspaceId,
          ...(team
            ? { workspace: { organizationId: team.organizationId } }
            : {
                userId,
                workspace: { ownerUserId: userId, organizationId: null },
              }),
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
    { userId, team }: ArchiveScope,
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
          mimeType: string;
        }[]
      >`
        SELECT DISTINCT ON (file."attachmentId") file."attachmentId" AS id,
          file."storageKey" AS path, file."fileName" AS name, file."size", file."digest",
          file."extension", file."mimeType", content."id" AS "contentId"
        FROM "ContentVersionFile" AS file
        JOIN "ContentVersion" AS version ON version."id" = file."versionId"
        JOIN "Content" AS content ON content."id" = version."contentId"
        JOIN "Workspace" AS workspace ON workspace."id" = content."workspaceId"
        WHERE content."workspaceId" = ${workspaceId}
          ${team ? Prisma.sql`AND workspace."organizationId" = ${team.organizationId}` : Prisma.sql`AND content."userId" = ${userId}`}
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
    return readVerifiedObject(
      this.storage,
      path,
      size,
      digest,
      MAX_ATTACHMENT_BYTES,
      signal,
    );
  }
}
