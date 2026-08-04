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

  async findById(id: string): Promise<Folder> {
    const folder = await this.prisma.folder.findFirst({
      where: {
        id,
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

  async update(id: string, dto: UpdateFolderDto): Promise<Folder> {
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

  async favorite(id: string, value: boolean): Promise<Folder> {
    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        isFavorite: value,
      },
    });
  }

  async archive(id: string, value: boolean): Promise<Folder> {
    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        isArchived: value,
      },
    });
  }

  async remove(id: string): Promise<Folder> {
    return this.prisma.folder.update({
      where: {
        id,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async findChildren(parentFolderId: string): Promise<Folder[]> {
    return this.prisma.folder.findMany({
      where: {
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
