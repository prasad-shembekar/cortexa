import {
  workspaceScope,
  workspaceSelection,
} from '../../common/workspace/workspace-context';
import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Content,
  Prisma,
  SearchOutboxEntityType,
  SearchOutboxOperation,
  WorkspaceActivityKind,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { BaseRepository } from '../../common/database/base.repository';
import { appendSearchOutboxEvent } from '../search-outbox/search-outbox.writer';
import { recordWorkspaceActivity } from './workspace-activity';
import {
  captureContentVersion,
  lockVersionedContent,
} from './content-snapshot';
import { restoreVersionFiles } from './version-files';
import { attachmentQuota } from '../attachment/attachment-quota';

import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

@Injectable()
export class ContentRepository extends BaseRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly config?: ConfigService,
  ) {
    super();
  }

  async create(
    id: string,
    userId: string,
    dto: CreateContentDto,
    blocks?: Omit<Prisma.ContentBlockCreateManyInput, 'contentId'>[],
    transaction?: Prisma.TransactionClient,
  ): Promise<Content> {
    const write = async (transaction: Prisma.TransactionClient) => {
      const workspace = await transaction.workspace.findFirst({
        where: workspaceSelection(userId),
        select: { id: true },
      });
      const activeWorkspace = this.throwIfNotFound(
        workspace,
        'Workspace not found',
      );

      if (dto.folderId) {
        const folder = await transaction.folder.findFirst({
          where: {
            id: dto.folderId,
            ...workspaceScope(userId),
            workspaceId: activeWorkspace.id,
            deletedAt: null,
          },
          select: { id: true },
        });
        this.throwIfNotFound(folder, `Folder '${dto.folderId}' not found`);
      }

      const content = await transaction.content.create({
        data: {
          id,
          userId,
          workspaceId: activeWorkspace.id,
          title: dto.title,
          description: dto.description,
          type: dto.type,
          visibility: dto.visibility,
          folderId: dto.folderId ?? null,
        },
      });

      if (blocks?.length) {
        await transaction.contentBlock.createMany({
          data: blocks.map((block) => ({ ...block, contentId: content.id })),
        });
      }
      await this.enqueue(transaction, content.id, userId);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_CREATED',
      );
      return content;
    };
    return transaction ? write(transaction) : this.prisma.$transaction(write);
  }

  async findById(userId: string, id: string): Promise<Content> {
    const content = await this.prisma.content.findFirst({
      where: {
        id,
        ...workspaceScope(userId),
        deletedAt: null,
      },
    });
    return this.throwIfNotFound(content, `Content '${id}' not found`);
  }

  async findTrash(
    userId: string,
    skip: number,
    take: number,
  ): Promise<Content[]> {
    return this.prisma.content.findMany({
      where: {
        ...workspaceScope(userId),
        deletedAt: { not: null },
      },
      skip,
      take,
      orderBy: { deletedAt: 'desc' },
    });
  }

  async countTrash(userId: string): Promise<number> {
    return this.prisma.content.count({
      where: {
        ...workspaceScope(userId),
        deletedAt: { not: null },
      },
    });
  }

  async restoreDeleted(userId: string, id: string): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      const deleted = await transaction.content.findFirst({
        where: {
          id,
          ...workspaceScope(userId),
          deletedAt: { not: null },
        },
      });
      this.throwIfNotFound(deleted, `Deleted content '${id}' not found`);

      const content = await transaction.content.update({
        where: { id },
        data: { deletedAt: null },
      });
      await this.enqueue(transaction, id, userId);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_RESTORED',
      );
      return content;
    });
  }

  async findMany(args: Prisma.ContentFindManyArgs): Promise<Content[]> {
    return this.prisma.content.findMany(args);
  }

  async count(where: Prisma.ContentWhereInput): Promise<number> {
    return this.prisma.content.count({ where });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateContentDto,
    version?: {
      id: string;
      blocks?: Prisma.ContentBlockCreateManyInput[];
      files?: Map<string, string>;
    },
    transaction?: Prisma.TransactionClient,
  ): Promise<Content> {
    const write = async (transaction: Prisma.TransactionClient) => {
      const existing = await lockVersionedContent(transaction, userId, id);

      let folderId = dto.folderId;
      if (folderId) {
        const folder = await transaction.folder.findFirst({
          where: {
            id: folderId,
            ...workspaceScope(userId),
            workspaceId: existing.workspaceId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!folder && version) folderId = null;
        else this.throwIfNotFound(folder, `Folder '${folderId}' not found`);
      }

      await captureContentVersion(transaction, existing, userId);
      if (version?.blocks) {
        await transaction.contentBlock.deleteMany({
          where: { contentId: id },
        });
        if (version.blocks.length)
          await transaction.contentBlock.createMany({ data: version.blocks });
      }
      if (version?.files) {
        await restoreVersionFiles(
          transaction,
          existing,
          version.id,
          version.files,
          attachmentQuota(this.config),
        );
      }
      const content = await transaction.content.update({
        where: { id },
        data: {
          title: dto.title,
          description: dto.description,
          type: dto.type,
          visibility: dto.visibility,
          folderId,
        },
      });
      await this.enqueue(transaction, id, userId);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_EDITED',
      );
      return content;
    };
    return transaction
      ? write(transaction)
      : this.prisma.$transaction(write, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
  }

  async remove(userId: string, id: string): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      await this.assertContentOwnership(transaction, userId, id);
      const content = await transaction.content.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.enqueue(transaction, id, userId, SearchOutboxOperation.DELETE);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_TRASHED',
      );
      return content;
    });
  }

  async archive(userId: string, id: string): Promise<Content> {
    return this.mutateAndEnqueue(
      userId,
      id,
      { archivedAt: new Date() },
      'CONTENT_ARCHIVED',
    );
  }

  async restore(userId: string, id: string): Promise<Content> {
    return this.mutateAndEnqueue(
      userId,
      id,
      { archivedAt: null },
      'CONTENT_UNARCHIVED',
    );
  }

  async favorite(userId: string, id: string): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      const current = await this.findOwnedContent(transaction, userId, id);
      const content = await transaction.content.update({
        where: { id },
        data: { favorite: !current.favorite },
      });
      await this.enqueue(transaction, id, userId);
      return content;
    });
  }

  async move(
    userId: string,
    id: string,
    folderId: string | null,
  ): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      const existing = await lockVersionedContent(transaction, userId, id);
      if (folderId) {
        const folder = await transaction.folder.findFirst({
          where: {
            id: folderId,
            ...workspaceScope(userId),
            workspaceId: existing.workspaceId,
            deletedAt: null,
          },
          select: { id: true },
        });
        this.throwIfNotFound(folder, `Folder '${folderId}' not found`);
      }

      if (existing.folderId === folderId) return existing;
      await captureContentVersion(transaction, existing, userId);
      const content = await transaction.content.update({
        where: { id },
        data: { folderId },
      });
      await this.enqueue(transaction, id, userId);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_MOVED',
      );
      return content;
    });
  }

  async duplicate(id: string, userId: string, newId: string): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      const source = await this.findOwnedContent(transaction, userId, id);
      const content = await transaction.content.create({
        data: {
          id: newId,
          userId,
          workspaceId: source.workspaceId,
          folderId: source.folderId,
          title: `${source.title} (Copy)`,
          description: source.description,
          type: source.type,
          visibility: source.visibility,
          favorite: false,
          createdBy: source.createdBy,
          updatedBy: source.updatedBy,
        },
      });
      await this.enqueue(transaction, newId, userId);
      await recordWorkspaceActivity(
        transaction,
        content,
        userId,
        'CONTENT_CREATED',
      );
      return content;
    });
  }

  private async mutateAndEnqueue(
    userId: string,
    id: string,
    data: Prisma.ContentUpdateInput,
    kind: WorkspaceActivityKind,
  ): Promise<Content> {
    return this.prisma.$transaction(async (transaction) => {
      await this.assertContentOwnership(transaction, userId, id);
      const content = await transaction.content.update({ where: { id }, data });
      await this.enqueue(transaction, id, userId);
      await recordWorkspaceActivity(transaction, content, userId, kind);
      return content;
    });
  }

  private async findOwnedContent(
    transaction: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<Content> {
    const content = await transaction.content.findFirst({
      where: {
        id,
        ...workspaceScope(userId),
        deletedAt: null,
      },
    });
    return this.throwIfNotFound(content, `Content '${id}' not found`);
  }

  private async assertContentOwnership(
    transaction: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<void> {
    await this.findOwnedContent(transaction, userId, id);
  }

  private async enqueue(
    transaction: Prisma.TransactionClient,
    entityId: string,
    userId: string,
    operation: SearchOutboxOperation = SearchOutboxOperation.UPSERT,
  ): Promise<void> {
    await appendSearchOutboxEvent(transaction, {
      entityType: SearchOutboxEntityType.CONTENT,
      entityId,
      userId,
      operation,
    });
  }
}
