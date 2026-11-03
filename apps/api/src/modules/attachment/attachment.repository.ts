import { Injectable } from '@nestjs/common';
import {
  Attachment,
  Content,
  Prisma,
  SearchOutboxEntityType,
  SearchOutboxOperation,
  StorageProvider,
} from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';
import { appendSearchOutboxEvent } from '../search-outbox/search-outbox.writer';

import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';

interface CreateUploadedAttachmentInput {
  contentId: string;
  storageProvider: StorageProvider;
  originalFileName: string;
  extension: string;
  path: string;
  thumbnailPath?: string;
  mimeType: string;
  size: number;
  checksum?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AttachmentRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /**
   * Create attachment metadata.
   */
  async create(
    userId: string,
    id: string,
    dto: CreateAttachmentDto,
  ): Promise<Attachment> {
    return this.prisma.$transaction(async (transaction) => {
      const content = await transaction.content.findFirst({
        where: { id: dto.contentId, userId },
        select: { id: true },
      });
      this.throwIfNotFound(content, `Content '${dto.contentId}' not found`);

      const attachment = await transaction.attachment.create({
        data: {
          id,
          contentId: dto.contentId,
          storageProvider: dto.storageProvider,
          originalFileName: dto.originalFileName,
          extension: dto.extension,
          path: dto.path,
          thumbnailPath: dto.thumbnailPath,
          mimeType: dto.mimeType,
          size: dto.size,
          checksum: dto.checksum,
          metadata: dto.metadata as Prisma.InputJsonValue | undefined,
        },
      });
      await this.enqueue(transaction, attachment.id, userId);
      return attachment;
    });
  }

  /**
   * Create attachment metadata after successful file upload.
   */
  async createUploaded(
    userId: string,
    id: string,
    input: CreateUploadedAttachmentInput,
  ): Promise<Attachment> {
    return this.prisma.$transaction(async (transaction) => {
      const content = await transaction.content.findFirst({
        where: { id: input.contentId, userId },
        select: { id: true },
      });
      this.throwIfNotFound(content, `Content '${input.contentId}' not found`);

      const attachment = await transaction.attachment.create({
        data: {
          id,
          contentId: input.contentId,
          storageProvider: input.storageProvider,
          originalFileName: input.originalFileName,
          extension: input.extension,
          path: input.path,
          thumbnailPath: input.thumbnailPath,
          mimeType: input.mimeType,
          size: input.size,
          checksum: input.checksum,
          metadata: input.metadata
            ? (input.metadata as Prisma.InputJsonValue)
            : undefined,
        },
      });
      await this.enqueue(transaction, attachment.id, userId);
      await transaction.documentProcessingOutboxEvent.create({
        data: {
          attachmentId: attachment.id,
          userId,
        },
      });
      return attachment;
    });
  }

  async findChunksForUser(userId: string, attachmentId: string) {
    return this.prisma.documentChunk.findMany({
      where: { attachmentId, attachment: { content: { userId } } },
      orderBy: { chunkIndex: 'asc' },
      take: 100,
      select: {
        id: true,
        chunkIndex: true,
        text: true,
        characterCount: true,
        startOffset: true,
        endOffset: true,
        metadata: true,
      },
    });
  }

  /**
   * Find attachment by id.
   */
  async findById(id: string): Promise<Attachment> {
    const attachment = await this.prisma.attachment.findUnique({
      where: {
        id,
      },
    });

    return this.throwIfNotFound(attachment, `Attachment '${id}' not found`);
  }

  /**
   * Find attachment for authenticated user.
   */
  async findByIdForUser(
    userId: string,
    attachmentId: string,
  ): Promise<Attachment> {
    const attachment = await this.prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        content: {
          userId,
        },
      },
    });

    return this.throwIfNotFound(
      attachment,
      `Attachment '${attachmentId}' not found`,
    );
  }

  /**
   * Find all attachments for authenticated user.
   */
  async findManyForUser(
    userId: string,
    storageProvider?: StorageProvider,
  ): Promise<Attachment[]> {
    return this.prisma.attachment.findMany({
      where: {
        content: {
          userId,
        },
        ...(storageProvider
          ? {
              storageProvider,
            }
          : {}),
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Count attachments for authenticated user.
   */
  async countForUser(
    userId: string,
    storageProvider?: StorageProvider,
  ): Promise<number> {
    return this.prisma.attachment.count({
      where: {
        content: {
          userId,
        },
        ...(storageProvider
          ? {
              storageProvider,
            }
          : {}),
      },
    });
  }

  /**
   * Find attachments by content.
   */
  async findByContent(contentId: string): Promise<Attachment[]> {
    return this.prisma.attachment.findMany({
      where: {
        contentId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Find attachments by content for authenticated user.
   */
  async findByContentForUser(
    userId: string,
    contentId: string,
  ): Promise<Attachment[]> {
    await this.findContentByIdForUser(userId, contentId);

    return this.prisma.attachment.findMany({
      where: {
        contentId,
        content: {
          userId,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Count attachments.
   */
  async count(where: Prisma.AttachmentWhereInput): Promise<number> {
    return this.prisma.attachment.count({
      where,
    });
  }

  /**
   * Update attachment.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateAttachmentDto,
  ): Promise<Attachment> {
    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.attachment.findFirst({
        where: { id, content: { userId } },
        select: { id: true },
      });
      this.throwIfNotFound(existing, `Attachment '${id}' not found`);

      const attachment = await transaction.attachment.update({
        where: { id },
        data: {
          originalFileName: dto.originalFileName,
          thumbnailPath:
            dto.thumbnailPath === undefined ? undefined : dto.thumbnailPath,
          checksum: dto.checksum,
          metadata:
            dto.metadata === undefined
              ? undefined
              : (dto.metadata as Prisma.InputJsonValue),
        },
      });
      await this.enqueue(transaction, id, userId);
      return attachment;
    });
  }

  /**
   * Delete attachment.
   */
  async delete(userId: string, id: string): Promise<Attachment> {
    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.attachment.findFirst({
        where: { id, content: { userId } },
        select: { id: true },
      });
      this.throwIfNotFound(existing, `Attachment '${id}' not found`);

      const attachment = await transaction.attachment.delete({ where: { id } });
      await this.enqueue(transaction, id, userId, SearchOutboxOperation.DELETE);
      return attachment;
    });
  }

  /**
   * Check whether attachment exists.
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.prisma.attachment.count({
      where: {
        id,
      },
    });

    return count > 0;
  }

  /**
   * Validate content ownership before an upload reaches object storage.
   */
  async assertContentOwnership(
    userId: string,
    contentId: string,
  ): Promise<void> {
    await this.findContentByIdForUser(userId, contentId);
  }

  private async enqueue(
    transaction: Prisma.TransactionClient,
    entityId: string,
    userId: string,
    operation: SearchOutboxOperation = SearchOutboxOperation.UPSERT,
  ): Promise<void> {
    await appendSearchOutboxEvent(transaction, {
      entityType: SearchOutboxEntityType.ATTACHMENT,
      entityId,
      userId,
      operation,
    });
  }

  /**
   * Validate content ownership.
   */
  private async findContentByIdForUser(
    userId: string,
    contentId: string,
  ): Promise<Content> {
    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        userId,
      },
    });

    return this.throwIfNotFound(content, `Content '${contentId}' not found`);
  }
}
