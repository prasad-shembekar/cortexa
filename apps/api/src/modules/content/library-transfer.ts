import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { workspaceSelection } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AttachmentService } from '../attachment/attachment.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { personalExportCollections } from '../auth/personal-export.service';
import {
  LIBRARY_ARCHIVE_UPLOAD_BYTES,
  parseLibraryArchive,
} from './library-archive-import';
import {
  LIBRARY_FORMAT,
  LIBRARY_MAX_BYTES,
  LIBRARY_MAX_ROWS,
  parseLibraryBundle,
  type LibraryBundle,
} from './library-transfer-format';

function idMap(items: { id: string }[]) {
  const result = new Map(items.map(({ id }) => [id, randomUUID()]));
  if (result.size !== items.length)
    throw new BadRequestException('The library contains duplicate IDs.');
  return result;
}

function reference(ids: Map<string, string>, id: string): string {
  const resolved = ids.get(id);
  if (!resolved)
    throw new BadRequestException(
      'The library contains an unresolved reference.',
    );
  return resolved;
}

function validateParents(rows: { id: string; parent?: string | null }[]) {
  const parents = new Map(rows.map(({ id, parent }) => [id, parent]));
  const checked = new Set<string>();
  for (const { id } of rows) {
    const visiting = new Set<string>();
    let current: string | null | undefined = id;
    while (current && !checked.has(current)) {
      if (!parents.has(current) || visiting.has(current)) {
        throw new BadRequestException(
          'The library contains an invalid hierarchy.',
        );
      }
      visiting.add(current);
      current = parents.get(current);
    }
    for (const member of visiting) checked.add(member);
  }
}

@Injectable()
export class LibraryTransferService {
  constructor(private readonly prisma: PrismaService) {}

  async export(userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const workspace = await this.workspace(tx, userId);
        if (workspace.organizationId) {
          const membership = await tx.organizationMember.findUnique({
            where: {
              organizationId_userId: {
                organizationId: workspace.organizationId,
                userId,
              },
            },
            select: { role: true },
          });
          if (!membership || membership.role === 'MEMBER')
            throw new ForbiddenException(
              'Only owners and administrators can export a team library.',
            );
        }
        const readers = personalExportCollections(
          tx,
          { workspaceId: workspace.id },
          true,
        );
        const portable = {
          folders: readers.folders,
          tags: readers.tags,
          contents: readers.contents,
          blocks: readers.blocks,
          assignments: readers.assignments,
          links: readers.links,
        };
        const collections: Record<string, unknown[]> = {};
        let rows = 0,
          bytes = 0;
        for (const [name, read] of Object.entries(portable)) {
          const collection: unknown[] = [];
          for (let skip = 0; ; skip += 100) {
            const page = await read({ skip, take: 100 });
            rows += page.length;
            bytes += Buffer.byteLength(JSON.stringify(page));
            if (rows > LIBRARY_MAX_ROWS || bytes > LIBRARY_MAX_BYTES) {
              throw new PayloadTooLargeException(
                'This library exceeds the portable JSON limit.',
              );
            }
            collection.push(...page);
            if (page.length < 100) break;
          }
          collections[name] = collection;
        }
        const folders = collections.folders as LibraryBundle['folders'];
        const contents = collections.contents as LibraryBundle['contents'];
        const folderIds = new Set(folders.map(({ id }) => id));
        const payload = Buffer.from(
          JSON.stringify({
            format: LIBRARY_FORMAT,
            ...collections,
            folders: folders.map(({ parentFolderId, ...folder }) => ({
              ...folder,
              parentFolderId:
                parentFolderId && folderIds.has(parentFolderId)
                  ? parentFolderId
                  : null,
            })),
            contents: contents.map(({ folderId, ...content }) => ({
              ...content,
              folderId: folderId && folderIds.has(folderId) ? folderId : null,
            })),
          }),
        );
        if (payload.length > LIBRARY_MAX_BYTES)
          throw new PayloadTooLargeException(
            'This library exceeds the portable JSON limit.',
          );
        return payload;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 15_000,
      },
    );
  }

  async import(userId: string, bytes: Buffer) {
    if (!bytes.length || bytes.length > LIBRARY_MAX_BYTES)
      throw new BadRequestException('Choose a Cortexa JSON file up to 10 MiB.');
    const { folderId, imported } = await this.importBundle(
      userId,
      parseLibraryBundle(bytes),
    );
    return { folderId, imported };
  }

  async importBundle(userId: string, bundle: LibraryBundle) {
    const folders = idMap(bundle.folders),
      contents = idMap(bundle.contents),
      blocks = idMap(bundle.blocks);
    idMap(bundle.tags);
    validateParents(
      bundle.folders.map(({ id, parentFolderId }) => ({
        id,
        parent: parentFolderId,
      })),
    );
    validateParents(
      bundle.blocks.map(({ id, parentBlockId }) => ({
        id,
        parent: parentBlockId,
      })),
    );
    const blockOwners = new Map(
      bundle.blocks.map(({ id, contentId }) => [id, contentId]),
    );
    for (const block of bundle.blocks) {
      if (
        block.parentBlockId &&
        blockOwners.get(block.parentBlockId) !== block.contentId
      ) {
        throw new BadRequestException(
          'Blocks must stay within their source document.',
        );
      }
    }
    const rootId = randomUUID();
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const { id: workspaceId } = await this.workspace(tx, userId);
          const scope = { userId, workspaceId };
          await tx.folder.create({
            data: {
              ...scope,
              id: rootId,
              name: `Imported library ${rootId.slice(0, 8)}`,
            },
          });
          if (bundle.folders.length)
            await tx.folder.createMany({
              data: bundle.folders.map(
                ({ id, parentFolderId, name, description }) => ({
                  ...scope,
                  id: reference(folders, id),
                  name,
                  description,
                  parentFolderId: parentFolderId
                    ? reference(folders, parentFolderId)
                    : rootId,
                }),
              ),
            });
          const tags = await this.importTags(tx, bundle, scope);
          if (bundle.contents.length)
            await tx.content.createMany({
              data: bundle.contents.map(
                ({ id, title, type, description, folderId }) => ({
                  ...scope,
                  id: reference(contents, id),
                  title,
                  type,
                  description,
                  folderId: folderId ? reference(folders, folderId) : rootId,
                  visibility: 'PRIVATE',
                }),
              ),
            });
          if (bundle.blocks.length)
            await tx.contentBlock.createMany({
              data: bundle.blocks.map(
                ({ id, contentId, parentBlockId, ...block }) => ({
                  ...block,
                  id: reference(blocks, id),
                  contentId: reference(contents, contentId),
                  parentBlockId: parentBlockId
                    ? reference(blocks, parentBlockId)
                    : null,
                }),
              ),
            });
          if (bundle.assignments.length)
            await tx.contentTag.createMany({
              data: bundle.assignments.map(({ contentId, tagId }) => ({
                contentId: reference(contents, contentId),
                tagId: reference(tags, tagId),
              })),
              skipDuplicates: true,
            });
          if (bundle.links.length)
            await tx.contentLink.createMany({
              data: bundle.links.map(({ sourceId, targetId }) => {
                if (sourceId === targetId)
                  throw new BadRequestException(
                    'An imported document cannot link to itself.',
                  );
                return {
                  id: randomUUID(),
                  workspaceId,
                  sourceId: reference(contents, sourceId),
                  targetId: reference(contents, targetId),
                };
              }),
              skipDuplicates: true,
            });
          await tx.searchOutboxEvent.createMany({
            data: [
              ...[rootId, ...folders.values()].map((entityId) => ({
                entityId,
                userId,
                entityType: 'FOLDER' as const,
                operation: 'UPSERT' as const,
              })),
              ...[...contents.values()].map((entityId) => ({
                entityId,
                userId,
                entityType: 'CONTENT' as const,
                operation: 'UPSERT' as const,
              })),
            ],
          });
          if (contents.size)
            await tx.workspaceActivity.createMany({
              data: [...contents.values()].map((contentId) => ({
                id: randomUUID(),
                workspaceId,
                contentId,
                actorId: userId,
                kind: 'CONTENT_CREATED',
              })),
            });
          return {
            folderId: rootId,
            imported: bundle.contents.length,
            contents,
          };
        },
        {
          timeout: 20_000,
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      ) {
        throw new BadRequestException(
          'The library contains conflicting records or the workspace changed. Review the file and retry.',
        );
      }
      throw error;
    }
  }

  private async workspace(tx: Prisma.TransactionClient, userId: string) {
    const workspace = await tx.workspace.findFirst({
      where: workspaceSelection(userId),
      select: { id: true, organizationId: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found.');
    return workspace;
  }

  private async importTags(
    tx: Prisma.TransactionClient,
    bundle: LibraryBundle,
    scope: { userId: string; workspaceId: string },
  ) {
    if (!bundle.tags.length) return new Map<string, string>();
    const unique = new Map(bundle.tags.map((tag) => [tag.name, tag]));
    await tx.tag.createMany({
      data: [...unique.values()].map(({ name, color }) => ({
        ...scope,
        id: randomUUID(),
        name,
        color,
      })),
      skipDuplicates: true,
    });
    const tags = await tx.tag.findMany({
      where: {
        workspaceId: scope.workspaceId,
        name: { in: [...unique.keys()] },
      },
      select: { id: true, name: true },
    });
    const names = new Map(tags.map(({ id, name }) => [name, id]));
    return new Map(
      bundle.tags.map(({ id, name }) => [id, reference(names, name)]),
    );
  }
}

@Injectable()
export class LibraryArchiveImportService {
  constructor(
    private readonly transfer: LibraryTransferService,
    private readonly attachments: AttachmentService,
  ) {}

  async import(userId: string, bytes: Buffer) {
    const { bundle, uploads } = await parseLibraryArchive(bytes);
    for (const file of uploads) this.attachments.validateUploadedFile(file);
    const { folderId, imported, contents } = await this.transfer.importBundle(
      userId,
      bundle,
    );
    const failed: { name: string; contentId: string }[] = [];
    for (const file of uploads) {
      const contentId = reference(contents, file.contentId);
      try {
        await this.attachments.upload(userId, file, { contentId });
      } catch {
        failed.push({ name: file.originalname, contentId });
      }
    }
    return {
      folderId,
      imported,
      attachmentsQueued: uploads.length - failed.length,
      failed,
    };
  }
}

@Controller({ path: 'library/transfer', version: '1' })
@UseGuards(JwtAuthGuard)
@Throttle({ default: { limit: 4, ttl: 60_000 } })
export class LibraryTransferController {
  constructor(
    private readonly transfer: LibraryTransferService,
    private readonly archives: LibraryArchiveImportService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async export(@CurrentUser() user: JwtPayload) {
    return new StreamableFile(await this.transfer.export(user.sub), {
      type: 'application/json; charset=utf-8',
      disposition: 'attachment; filename="cortexa-library.json"',
    });
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: LIBRARY_MAX_BYTES, files: 1, fields: 0 },
    }),
  )
  import(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Choose a Cortexa JSON file.');
    return this.transfer.import(user.sub, file.buffer);
  }

  @Post('archive')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: LIBRARY_ARCHIVE_UPLOAD_BYTES, files: 1, fields: 0 },
    }),
  )
  importArchive(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Choose a Cortexa archive.');
    return this.archives.import(user.sub, file.buffer);
  }
}
