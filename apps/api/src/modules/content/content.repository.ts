import { Injectable } from '@nestjs/common';
import { Content, Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { BaseRepository } from '../../common/database/base.repository';

import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

@Injectable()
export class ContentRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(
    id: string,
    userId: string,
    dto: CreateContentDto,
  ): Promise<Content> {
    if (dto.folderId) {
      await this.assertFolderOwnership(userId, dto.folderId);
    }

    return this.prisma.content.create({
      data: {
        id,

        userId,

        title: dto.title,
        description: dto.description,

        type: dto.type,
        visibility: dto.visibility,

        folderId: dto.folderId ?? null,
      },
    });
  }

  async findById(userId: string, id: string): Promise<Content> {
    const content = await this.prisma.content.findFirst({
      where: {
        id,
        userId,
      },
    });

    return this.throwIfNotFound(content, `Content '${id}' not found`);
  }

  async findMany(args: Prisma.ContentFindManyArgs): Promise<Content[]> {
    return this.prisma.content.findMany(args);
  }

  async count(where: Prisma.ContentWhereInput): Promise<number> {
    return this.prisma.content.count({
      where,
    });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateContentDto,
  ): Promise<Content> {
    await this.findById(userId, id);

    if (dto.folderId) {
      await this.assertFolderOwnership(userId, dto.folderId);
    }

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        title: dto.title,
        description: dto.description,
        type: dto.type,
        visibility: dto.visibility,
        folderId: dto.folderId,
      },
    });
  }

  async remove(userId: string, id: string): Promise<Content> {
    await this.findById(userId, id);

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async archive(userId: string, id: string): Promise<Content> {
    await this.findById(userId, id);

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        archivedAt: new Date(),
      },
    });
  }

  async restore(userId: string, id: string): Promise<Content> {
    await this.findById(userId, id);

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        archivedAt: null,
      },
    });
  }

  async favorite(userId: string, id: string): Promise<Content> {
    const content = await this.findById(userId, id);

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        favorite: !content.favorite,
      },
    });
  }

  async move(
    userId: string,
    id: string,
    folderId: string | null,
  ): Promise<Content> {
    await this.findById(userId, id);

    if (folderId) {
      await this.assertFolderOwnership(userId, folderId);
    }

    return this.prisma.content.update({
      where: {
        id,
      },
      data: {
        folderId,
      },
    });
  }

  private async assertFolderOwnership(
    userId: string,
    folderId: string,
  ): Promise<void> {
    const folder = await this.prisma.folder.findFirst({
      where: {
        id: folderId,
        userId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    this.throwIfNotFound(folder, `Folder '${folderId}' not found`);
  }

  async duplicate(id: string, userId: string, newId: string): Promise<Content> {
    const content = await this.findById(userId, id);

    return this.prisma.content.create({
      data: {
        id: newId,

        userId,

        folderId: content.folderId,

        title: `${content.title} (Copy)`,

        description: content.description,

        type: content.type,

        visibility: content.visibility,

        favorite: false,

        createdBy: content.createdBy,

        updatedBy: content.updatedBy,
      },
    });
  }
}
