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

  async create(dto: CreateContentDto): Promise<Content> {
    return this.prisma.content.create({
      data: {
        id: crypto.randomUUID(), // TODO: Replace with ULID generator

        title: dto.title,
        description: dto.description,

        type: dto.type,
        visibility: dto.visibility,

        // TODO: Replace with authenticated user id
        userId: 'SYSTEM',

        folderId: dto.folderId ?? null,
      },
    });
  }

  async findById(id: string): Promise<Content> {
    const content = await this.prisma.content.findUnique({
      where: {
        id,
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

  async update(id: string, dto: UpdateContentDto): Promise<Content> {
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

  async remove(id: string): Promise<Content> {
    return this.prisma.content.delete({
      where: {
        id,
      },
    });
  }
}
