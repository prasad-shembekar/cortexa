import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
      await this.assertParentDoesNotCreateCycle(userId, id, dto.parentFolderId);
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

    if (
      parentFolderId !== null &&
      typeof parentFolderId !== 'string'
    ) {
      return { found: false };
    }

    return { found: true, parentFolderId };
  }

  private async assertParentDoesNotCreateCycle(
    userId: string,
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
        await this.prisma.folder.findUnique({
          where: {
            id: currentFolderId,
            userId,
            deletedAt: null,
          },
          select: {
            parentFolderId: true,
          },
        }),
      );

      if (!parentLookup.found) {
        throw new NotFoundException(`Folder '${currentFolderId}' not found`);
      }

      currentFolderId = parentLookup.parentFolderId;
    }
  }

  async favorite(userId: string, id: string, value: boolean): Promise<Folder> {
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

  async archive(userId: string, id: string, value: boolean): Promise<Folder> {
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
