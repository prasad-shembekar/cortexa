import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Folder,
  Prisma,
  SearchOutboxEntityType,
  SearchOutboxOperation,
} from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';
import { appendSearchOutboxEvent } from '../search-outbox/search-outbox.writer';

import { CreateFolderDto } from './dto/create-folder.dto';
import { UpdateFolderDto } from './dto/update-folder.dto';

@Injectable()
export class FolderRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    userId: string,
    id: string,
    dto: CreateFolderDto,
  ): Promise<Folder> {
    return this.prisma.$transaction(async (transaction) => {
      const workspace = await transaction.workspace.findFirst({
        where: { ownerUserId: userId, slug: 'personal' },
        select: { id: true },
      });
      const personalWorkspace = this.throwIfNotFound(
        workspace,
        'Personal workspace not found',
      );

      if (dto.parentFolderId) {
        const parent = await transaction.folder.findFirst({
          where: {
            id: dto.parentFolderId,
            userId,
            workspaceId: personalWorkspace.id,
            deletedAt: null,
          },
          select: { id: true },
        });
        this.throwIfNotFound(
          parent,
          `Folder '${dto.parentFolderId}' not found`,
        );
      }

      const folder = await transaction.folder.create({
        data: {
          id,
          userId,
          workspaceId: personalWorkspace.id,
          parentFolderId: dto.parentFolderId ?? null,
          name: dto.name,
          description: dto.description,
          slug: dto.slug,
          icon: dto.icon,
          color: dto.color,
        },
      });
      await this.enqueue(transaction, id, userId);
      return folder;
    });
  }

  async findById(userId: string, id: string): Promise<Folder> {
    const folder = await this.prisma.folder.findFirst({
      where: {
        id,
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        deletedAt: null,
      },
    });
    return this.throwIfNotFound(folder, `Folder '${id}' not found`);
  }

  async findTrash(
    userId: string,
    skip: number,
    take: number,
  ): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        deletedAt: { not: null },
      },
      skip,
      take,
      orderBy: { deletedAt: 'desc' },
    });
  }

  async countTrash(userId: string): Promise<number> {
    return this.prisma.folder.count({
      where: {
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        deletedAt: { not: null },
      },
    });
  }

  async restoreDeleted(userId: string, id: string): Promise<Folder> {
    return this.prisma.$transaction(async (transaction) => {
      const deleted = await transaction.folder.findFirst({
        where: {
          id,
          userId,
          workspace: { ownerUserId: userId, slug: 'personal' },
          deletedAt: { not: null },
        },
      });
      const existingDeleted = this.throwIfNotFound(
        deleted,
        `Deleted folder '${id}' not found`,
      );

      if (existingDeleted.parentFolderId) {
        const parent = await transaction.folder.findFirst({
          where: {
            id: existingDeleted.parentFolderId,
            userId,
            workspaceId: existingDeleted.workspaceId,
            workspace: { ownerUserId: userId, slug: 'personal' },
            deletedAt: null,
          },
          select: { id: true },
        });
        this.throwIfNotFound(
          parent,
          'Restore the parent folder before restoring this folder',
        );
      }

      const folder = await transaction.folder.update({
        where: { id },
        data: { deletedAt: null },
      });
      await this.enqueue(transaction, id, userId);
      return folder;
    });
  }

  async findMany(args: Prisma.FolderFindManyArgs): Promise<Folder[]> {
    return this.prisma.folder.findMany(args);
  }

  async count(where: Prisma.FolderWhereInput): Promise<number> {
    return this.prisma.folder.count({ where });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateFolderDto,
  ): Promise<Folder> {
    return this.prisma.$transaction(async (transaction) => {
      const existing = await this.findOwnedFolder(transaction, userId, id);
      if (dto.parentFolderId) {
        const parent = await transaction.folder.findFirst({
          where: {
            id: dto.parentFolderId,
            userId,
            workspaceId: existing.workspaceId,
            deletedAt: null,
          },
          select: { id: true },
        });
        this.throwIfNotFound(
          parent,
          `Folder '${dto.parentFolderId}' not found`,
        );
        await this.assertParentDoesNotCreateCycle(
          transaction,
          userId,
          existing.workspaceId,
          id,
          dto.parentFolderId,
        );
      }

      const folder = await transaction.folder.update({
        where: { id },
        data: {
          parentFolderId: dto.parentFolderId,
          name: dto.name,
          description: dto.description,
          slug: dto.slug,
          icon: dto.icon,
          color: dto.color,
        },
      });
      await this.enqueue(transaction, id, userId);
      return folder;
    });
  }

  private readParentFolder(
    value: unknown,
  ): { found: true; parentFolderId: string | null } | { found: false } {
    if (
      typeof value !== 'object' ||
      value === null ||
      !('parentFolderId' in value)
    ) {
      return { found: false };
    }

    const parentFolderId = value.parentFolderId;
    if (parentFolderId !== null && typeof parentFolderId !== 'string') {
      return { found: false };
    }

    return { found: true, parentFolderId };
  }

  private async assertParentDoesNotCreateCycle(
    transaction: Prisma.TransactionClient,
    userId: string,
    workspaceId: string,
    folderId: string,
    parentFolderId: string,
  ): Promise<void> {
    const visited = new Set<string>();
    let currentFolderId: string | null = parentFolderId;

    while (currentFolderId) {
      if (currentFolderId === folderId) {
        throw new BadRequestException(
          'A folder cannot be moved into itself or one of its descendants',
        );
      }
      if (visited.has(currentFolderId)) {
        throw new BadRequestException(
          'The existing folder hierarchy contains a cycle',
        );
      }
      visited.add(currentFolderId);

      const parentLookup = this.readParentFolder(
        await transaction.folder.findUnique({
          where: {
            id: currentFolderId,
            userId,
            workspaceId,
            workspace: { ownerUserId: userId, slug: 'personal' },
            deletedAt: null,
          },
          select: { parentFolderId: true },
        }),
      );

      if (!parentLookup.found) {
        throw new NotFoundException(`Folder '${currentFolderId}' not found`);
      }
      currentFolderId = parentLookup.parentFolderId;
    }
  }

  async favorite(userId: string, id: string, value: boolean): Promise<Folder> {
    return this.mutateAndEnqueue(userId, id, { isFavorite: value });
  }

  async archive(userId: string, id: string, value: boolean): Promise<Folder> {
    return this.mutateAndEnqueue(userId, id, { isArchived: value });
  }

  async remove(userId: string, id: string): Promise<Folder> {
    return this.prisma.$transaction(async (transaction) => {
      await this.findOwnedFolder(transaction, userId, id);
      const folder = await transaction.folder.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.enqueue(transaction, id, userId, SearchOutboxOperation.DELETE);
      return folder;
    });
  }

  async findChildren(
    userId: string,
    parentFolderId: string,
  ): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        parentFolderId,
        deletedAt: null,
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findRootFolders(userId: string): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        parentFolderId: null,
        deletedAt: null,
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  private async mutateAndEnqueue(
    userId: string,
    id: string,
    data: Prisma.FolderUpdateInput,
  ): Promise<Folder> {
    return this.prisma.$transaction(async (transaction) => {
      await this.findOwnedFolder(transaction, userId, id);
      const folder = await transaction.folder.update({ where: { id }, data });
      await this.enqueue(transaction, id, userId);
      return folder;
    });
  }

  private async findOwnedFolder(
    transaction: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<Folder> {
    const folder = await transaction.folder.findFirst({
      where: {
        id,
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        deletedAt: null,
      },
    });
    return this.throwIfNotFound(folder, `Folder '${id}' not found`);
  }

  private async enqueue(
    transaction: Prisma.TransactionClient,
    entityId: string,
    userId: string,
    operation: SearchOutboxOperation = SearchOutboxOperation.UPSERT,
  ): Promise<void> {
    await appendSearchOutboxEvent(transaction, {
      entityType: SearchOutboxEntityType.FOLDER,
      entityId,
      userId,
      operation,
    });
  }
}
