import { ConflictException, Injectable } from '@nestjs/common';
import { Content, ContentTag, Prisma, Tag } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

@Injectable()
export class TagRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(userId: string, id: string, dto: CreateTagDto): Promise<Tag> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const workspace = await transaction.workspace.findFirst({
          where: { ownerUserId: userId, slug: 'personal' },
          select: { id: true },
        });
        const personalWorkspace = this.throwIfNotFound(
          workspace,
          'Personal workspace not found',
        );
        return transaction.tag.create({
          data: {
            id,
            userId,
            workspaceId: personalWorkspace.id,
            name: dto.name.trim(),
            color: dto.color,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A tag with this name already exists');
      }

      throw error;
    }
  }

  async findManyForUser(userId: string): Promise<Tag[]> {
    return this.prisma.tag.findMany({
      where: { userId, workspace: { ownerUserId: userId, slug: 'personal' } },
      orderBy: { name: 'asc' },
    });
  }

  async findByIdForUser(userId: string, id: string): Promise<Tag> {
    const tag = await this.prisma.tag.findFirst({
      where: {
        id,
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
      },
    });

    return this.throwIfNotFound(tag, `Tag '${id}' not found`);
  }

  async update(userId: string, id: string, dto: UpdateTagDto): Promise<Tag> {
    await this.findByIdForUser(userId, id);

    try {
      return await this.prisma.tag.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          color: dto.color,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A tag with this name already exists');
      }

      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<Tag> {
    await this.findByIdForUser(userId, id);

    return this.prisma.tag.delete({
      where: { id },
    });
  }

  async findForContent(userId: string, contentId: string): Promise<Tag[]> {
    const content = await this.findContentByIdForUser(userId, contentId);

    const assignments = await this.prisma.contentTag.findMany({
      where: {
        contentId,
        tag: { userId, workspaceId: content.workspaceId },
      },
      select: { tag: true },
      orderBy: { tag: { name: 'asc' } },
    });

    return assignments.map(({ tag }) => tag);
  }

  async assignToContent(
    userId: string,
    contentId: string,
    tagId: string,
  ): Promise<ContentTag> {
    const content = await this.findContentByIdForUser(userId, contentId);
    const tag = await this.findByIdForUser(userId, tagId);
    if (content.workspaceId !== tag.workspaceId) {
      throw new ConflictException(
        'Content and tag must belong to the same workspace',
      );
    }

    return this.prisma.contentTag.upsert({
      where: {
        contentId_tagId: { contentId, tagId },
      },
      update: {},
      create: { contentId, tagId },
    });
  }

  async removeFromContent(
    userId: string,
    contentId: string,
    tagId: string,
  ): Promise<{ count: number }> {
    const content = await this.findContentByIdForUser(userId, contentId);
    const tag = await this.findByIdForUser(userId, tagId);
    if (content.workspaceId !== tag.workspaceId) {
      throw new ConflictException(
        'Content and tag must belong to the same workspace',
      );
    }

    return this.prisma.contentTag.deleteMany({
      where: { contentId, tagId },
    });
  }

  private async findContentByIdForUser(
    userId: string,
    contentId: string,
  ): Promise<Content> {
    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        userId,
        workspace: { ownerUserId: userId, slug: 'personal' },
        deletedAt: null,
      },
    });

    return this.throwIfNotFound(content, `Content '${contentId}' not found`);
  }
}
