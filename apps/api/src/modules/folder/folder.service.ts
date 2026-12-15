import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { workspaceScope } from '../../common/workspace/workspace-context';

import { LoggerService } from '../../common/logger/logger.service';
import { IdService } from '../../common/id';

import { FolderRepository } from './folder.repository';

import { CreateFolderDto } from './dto/create-folder.dto';
import { QueryFolderDto } from './dto/query-folder.dto';
import { UpdateFolderDto } from './dto/update-folder.dto';

import { FolderTree } from './interfaces/folder-tree.interface';

@Injectable()
export class FolderService {
  constructor(
    private readonly repository: FolderRepository,

    private readonly idService: IdService,

    private readonly logger: LoggerService,
  ) {}

  async create(userId: string, dto: CreateFolderDto) {
    this.logger.info('Creating folder');

    const folder = await this.repository.create(
      userId,
      this.idService.generate(),
      dto,
    );

    return folder;
  }

  async findAll(userId: string, query: QueryFolderDto) {
    this.logger.info('Fetching folders');

    const { page, limit, search, favorite, archived, sortBy, order } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.FolderWhereInput = {
      ...workspaceScope(userId),
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        {
          name: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (favorite !== undefined) {
      where.isFavorite = favorite;
    }

    if (archived !== undefined) {
      where.isArchived = archived;
    }

    const [data, total] = await Promise.all([
      this.repository.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: order,
        },
      }),
      this.repository.count(where),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findTrash(userId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.repository.findTrash(userId, skip, limit),
      this.repository.countTrash(userId),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async restoreDeleted(userId: string, id: string) {
    this.logger.info(`Restoring deleted folder ${id} for user ${userId}`);
    return this.repository.restoreDeleted(userId, id);
  }

  async findOne(userId: string, id: string) {
    this.logger.info(`Fetching folder ${id} for user ${userId}`);

    return this.repository.findById(userId, id);
  }

  async update(userId: string, id: string, dto: UpdateFolderDto) {
    this.logger.info(`Updating folder ${id} for user ${userId}`);

    const folder = await this.repository.update(userId, id, dto);

    return folder;
  }

  async remove(userId: string, id: string) {
    this.logger.info(`Deleting folder ${id} for user ${userId}`);

    const folder = await this.repository.remove(userId, id);

    return folder;
  }

  async favorite(userId: string, id: string) {
    const folder = await this.repository.favorite(userId, id, true);

    return folder;
  }

  async unfavorite(userId: string, id: string) {
    const folder = await this.repository.favorite(userId, id, false);

    return folder;
  }

  async archive(userId: string, id: string) {
    const folder = await this.repository.archive(userId, id, true);

    return folder;
  }

  async restore(userId: string, id: string) {
    const folder = await this.repository.archive(userId, id, false);

    return folder;
  }

  async tree(userId: string): Promise<FolderTree[]> {
    const roots = await this.repository.findRootFolders(userId);

    const build = async (parentId: string): Promise<FolderTree[]> => {
      const children = await this.repository.findChildren(userId, parentId);

      return Promise.all(
        children.map(async (folder) => ({
          id: folder.id,
          name: folder.name,
          icon: folder.icon,
          color: folder.color,
          parentFolderId: folder.parentFolderId,
          children: await build(folder.id),
        })),
      );
    };

    return Promise.all(
      roots.map(async (folder) => ({
        id: folder.id,
        name: folder.name,
        icon: folder.icon,
        color: folder.color,
        parentFolderId: folder.parentFolderId,
        children: await build(folder.id),
      })),
    );
  }
}
