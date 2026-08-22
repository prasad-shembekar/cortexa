import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

import { IdService } from '../../common/id';
import { SearchIndexService } from '../search/search-index.service';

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

    private readonly searchIndexService: SearchIndexService,

    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {}

  async create(userId: string, dto: CreateFolderDto) {
    this.logger.info('Creating folder');

    const folder = await this.repository.create(
      userId,
      this.idService.generate(),
      dto,
    );

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async findAll(userId: string, query: QueryFolderDto) {
    this.logger.info('Fetching folders');

    const { page, limit, search, favorite, archived, sortBy, order } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.FolderWhereInput = {
      userId,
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

  async findOne(id: string) {
    this.logger.info(`Fetching folder ${id}`);

    return this.repository.findById(id);
  }

  async update(id: string, dto: UpdateFolderDto) {
    this.logger.info(`Updating folder ${id}`);

    await this.repository.findById(id);

    const folder = await this.repository.update(id, dto);

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async remove(id: string) {
    this.logger.info(`Deleting folder ${id}`);

    await this.repository.findById(id);

    const folder = await this.repository.remove(id);

    await this.searchIndexService.deleteFolder(id);

    return folder;
  }

  async favorite(id: string) {
    await this.repository.findById(id);

    const folder = await this.repository.favorite(id, true);

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async unfavorite(id: string) {
    await this.repository.findById(id);

    const folder = await this.repository.favorite(id, false);

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async archive(id: string) {
    await this.repository.findById(id);

    const folder = await this.repository.archive(id, true);

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async restore(id: string) {
    await this.repository.findById(id);

    const folder = await this.repository.archive(id, false);

    await this.searchIndexService.indexFolder(folder);

    return folder;
  }

  async tree(userId: string): Promise<FolderTree[]> {
    const roots = await this.repository.findRootFolders(userId);

    const build = async (parentId: string): Promise<FolderTree[]> => {
      const children = await this.repository.findChildren(parentId);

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
