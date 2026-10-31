import { Injectable } from '@nestjs/common';
import { Folder, Prisma } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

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
    if (dto.parentFolderId) {
      await this.findById(userId, dto.parentFolderId);
    }

    return this.prisma.folder.create({
      data: {
        id,

        userId,

        parentFolderId: dto.parentFolderId ?? null,

        name: dto.name,

        description: dto.description,

        slug: dto.slug,

        icon: dto.icon,

        color: dto.color,
      },
    });
  }

  async findById(userId: string, id: string): Promise<Folder> {
    const folder = await this.prisma.folder.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    return this.throwIfNotFound(folder, `Folder '${id}' not found`);
  }

  async findMany(args: Prisma.FolderFindManyArgs): Promise<Folder[]> {
    return this.prisma.folder.findMany(args);
  }

  async count(where: Prisma.FolderWhereInput): Promise<number> {
    return this.prisma.folder.count({
      where,
    });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateFolderDto,
  ): Promise<Folder> {
    await this.findById(userId, id);

    if (dto.parentFolderId) {
      await this.findById(userId, dto.parentFolderId);
    }

    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        parentFolderId: dto.parentFolderId,

        name: dto.name,

        description: dto.description,

        slug: dto.slug,

        icon: dto.icon,

        color: dto.color,
      },
    });
  }

  async favorite(
    userId: string,
    id: string,
    value: boolean,
  ): Promise<Folder> {
    await this.findById(userId, id);

    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        isFavorite: value,
      },
    });
  }

  async archive(
    userId: string,
    id: string,
    value: boolean,
  ): Promise<Folder> {
    await this.findById(userId, id);

    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        isArchived: value,
      },
    });
  }

  async remove(userId: string, id: string): Promise<Folder> {
    await this.findById(userId, id);

    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async findChildren(
    userId: string,
    parentFolderId: string,
  ): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
        userId,
        parentFolderId,
        deletedAt: null,
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });
  }

  async findRootFolders(userId: string): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
        userId,
        parentFolderId: null,
        deletedAt: null,
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });
  }
}
