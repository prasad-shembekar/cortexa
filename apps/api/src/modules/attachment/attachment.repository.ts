import { Injectable } from '@nestjs/common';
import { Attachment, Content, Prisma, StorageProvider } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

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
    await this.findContentByIdForUser(userId, dto.contentId);

    return this.prisma.attachment.create({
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
  }

  /**
   * Create attachment metadata after successful file upload.
   */
  async createUploaded(
    userId: string,
    id: string,
    input: CreateUploadedAttachmentInput,
  ): Promise<Attachment> {
    await this.findContentByIdForUser(userId, input.contentId);

    return this.prisma.attachment.create({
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
    await this.findByIdForUser(userId, id);

    return this.prisma.attachment.update({
      where: {
        id,
      },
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
  }

  /**
   * Delete attachment.
   */
  async delete(userId: string, id: string): Promise<Attachment> {
    await this.findByIdForUser(userId, id);

    return this.prisma.attachment.delete({
      where: {
        id,
      },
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
