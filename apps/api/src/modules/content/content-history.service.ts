import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ContentType, Visibility } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { ContentRepository } from './content.repository';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Injectable()
export class ContentHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentRepository: ContentRepository,
  ) {}

  async listComments(userId: string, contentId: string) {
    await this.requireOwnedContent(userId, contentId);
    return this.prisma.contentComment.findMany({
      where: { contentId, deletedAt: null, parentCommentId: null },
      orderBy: { createdAt: 'asc' },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        replies: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });
  }

  async createComment(
    userId: string,
    contentId: string,
    dto: CreateCommentDto,
  ) {
    const content = await this.requireOwnedContent(userId, contentId);
    if (dto.parentCommentId) {
      const parent = await this.prisma.contentComment.findFirst({
        where: {
          id: dto.parentCommentId,
          contentId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!parent) throw new NotFoundException('Parent comment not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const comment = await tx.contentComment.create({
        data: {
          id: randomUUID(),
          contentId,
          authorId: userId,
          parentCommentId: dto.parentCommentId,
          body: dto.body.trim(),
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });

      if (content.userId !== userId) {
        await tx.notification.create({
          data: {
            id: randomUUID(),
            userId: content.userId,
            type: 'CONTENT_COMMENT',
            title: 'New comment on your information',
            body: dto.body.trim().slice(0, 240),
            resourceType: 'CONTENT',
            resourceId: contentId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          action: 'CONTENT_COMMENT_CREATED',
          resourceType: 'CONTENT_COMMENT',
          resourceId: comment.id,
          metadata: { contentId },
        },
      });

      return comment;
    });
  }

  async updateComment(
    userId: string,
    contentId: string,
    commentId: string,
    dto: UpdateCommentDto,
  ) {
    await this.requireOwnedContent(userId, contentId);
    const updated = await this.prisma.contentComment.updateMany({
      where: {
        id: commentId,
        contentId,
        authorId: userId,
        deletedAt: null,
      },
      data: { body: dto.body.trim(), editedAt: new Date() },
    });
    if (updated.count !== 1) throw new NotFoundException('Comment not found');

    return this.prisma.contentComment.findUnique({
      where: { id: commentId },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });
  }

  async deleteComment(userId: string, contentId: string, commentId: string) {
    await this.requireOwnedContent(userId, contentId);
    const deleted = await this.prisma.contentComment.updateMany({
      where: {
        id: commentId,
        contentId,
        authorId: userId,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    if (deleted.count !== 1) throw new NotFoundException('Comment not found');
    return { id: commentId, deleted: true };
  }

  async listVersions(userId: string, contentId: string) {
    await this.requireOwnedContent(userId, contentId);
    return this.prisma.contentVersion.findMany({
      where: { contentId },
      orderBy: { versionNumber: 'desc' },
      select: {
        id: true,
        versionNumber: true,
        createdAt: true,
        createdBy: {
          select: { id: true, displayName: true },
        },
        snapshot: true,
      },
    });
  }

  async restoreVersion(userId: string, contentId: string, versionId: string) {
    await this.requireOwnedContent(userId, contentId);
    const version = await this.prisma.contentVersion.findFirst({
      where: { id: versionId, contentId },
    });
    if (!version) throw new NotFoundException('Content version not found');

    const snapshot = version.snapshot;
    if (
      typeof snapshot !== 'object' ||
      snapshot === null ||
      Array.isArray(snapshot)
    ) {
      throw new BadRequestException('The stored content version is invalid');
    }

    const value = snapshot as Record<string, unknown>;
    if (
      typeof value.title !== 'string' ||
      typeof value.type !== 'string' ||
      typeof value.visibility !== 'string' ||
      !Object.values(ContentType).includes(value.type as ContentType) ||
      !Object.values(Visibility).includes(value.visibility as Visibility)
    ) {
      throw new BadRequestException('The stored content version is incomplete');
    }

    return this.contentRepository.update(userId, contentId, {
      title: value.title,
      description:
        typeof value.description === 'string' ? value.description : undefined,
      type: value.type as ContentType,
      visibility: value.visibility as Visibility,
      folderId: typeof value.folderId === 'string' ? value.folderId : undefined,
    });
  }

  private async requireOwnedContent(userId: string, contentId: string) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, userId, deletedAt: null },
    });
    if (!content) throw new NotFoundException('Content not found');
    return content;
  }
}
