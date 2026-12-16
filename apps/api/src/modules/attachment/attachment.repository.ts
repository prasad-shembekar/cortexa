import {
  workspaceScope,
  workspaceSelection,
} from '../../common/workspace/workspace-context';
import { ConflictException, Injectable } from '@nestjs/common';
import {
  Attachment,
  Content,
  DocumentProcessingStatus,
  Prisma,
  SearchOutboxEntityType,
  SearchOutboxOperation,
  StorageProvider,
} from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';
import { appendSearchOutboxEvent } from '../search-outbox/search-outbox.writer';
import { lockActiveAccount } from '../auth/active-account-lock';

import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';
import { recordWorkspaceActivity } from '../content/workspace-activity';
import { scheduleUnreferencedObject } from '../content/version-files';
import {
  attachmentUsage,
  effectiveAttachmentQuota,
  reserveDocumentQuota,
  type AttachmentQuota,
} from './attachment-quota';
import {
  captureContentVersion,
  lockVersionedContent,
} from '../content/content-snapshot';

interface CreateUploadedAttachmentInput {
  batchUpload?: { batchId: string; position: number; lease: string };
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
  cleanupReserved?: boolean;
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
      await lockActiveAccount(transaction, userId);
      const owner = await lockVersionedContent(
        transaction,
        userId,
        dto.contentId,
      );
      await captureContentVersion(transaction, owner, userId);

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
      await this.enqueue(transaction, attachment.id, owner.userId);
      await recordWorkspaceActivity(
        transaction,
        owner,
        userId,
        'ATTACHMENT_ADDED',
      );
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
      if (input.cleanupReserved) {
        const [actor] = await transaction.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User"
          WHERE "id" = ${userId} AND "deletedAt" IS NULL FOR UPDATE
        `;
        this.throwIfNotFound(actor, 'Upload account is unavailable');
        const reservation = await transaction.managedObjectDeletion.deleteMany({
          where: {
            key: input.path,
            attempts: 0,
            availableAt: { gt: new Date() },
          },
        });
        if (reservation.count !== 1) {
          throw new ConflictException('The upload expired. Please try again.');
        }
      }
      const owner = await lockVersionedContent(
        transaction,
        userId,
        input.contentId,
      );
      await captureContentVersion(transaction, owner, userId);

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
      if (input.batchUpload) {
        const updated = await transaction.attachmentBatchItem.updateMany({
          where: {
            ...input.batchUpload,
            expiresAt: { gt: new Date() },
            batch: { userId, contentId: owner.id },
          },
          data: {
            attachmentId: attachment.id,
            uploadedAt: new Date(),
            lease: null,
            expiresAt: null,
          },
        });
        if (!updated.count) {
          throw new ConflictException(
            'The batch upload expired. Please retry.',
          );
        }
      }
      await this.enqueue(transaction, attachment.id, owner.userId);
      await transaction.documentProcessingOutboxEvent.create({
        data: {
          attachmentId: attachment.id,
          userId: owner.userId,
        },
      });
      await recordWorkspaceActivity(
        transaction,
        owner,
        userId,
        'ATTACHMENT_ADDED',
      );
      return attachment;
    });
  }

  async retryProcessing(userId: string, id: string, limit?: AttachmentQuota) {
    return this.prisma.$transaction(async (transaction) => {
      const scope = {
        id,
        content: { ...workspaceScope(userId), deletedAt: null },
      };
      const attachment = this.throwIfNotFound(
        await transaction.attachment.findFirst({
          where: scope,
          select: { content: { select: { userId: true, workspaceId: true } } },
        }),
        'Attachment not found',
      );
      if (limit) {
        await reserveDocumentQuota(
          transaction,
          attachment.content.workspaceId,
          limit,
          0,
        );
      }
      const updated = await transaction.attachment.updateMany({
        where: {
          ...scope,
          scanState: { not: 'QUARANTINED' },
          processingStatus: DocumentProcessingStatus.FAILED,
        },
        data: {
          processingStatus: DocumentProcessingStatus.PENDING,
          processingError: null,
          processedAt: null,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException('Only failed processing can be retried.');
      }
      await transaction.documentProcessingOutboxEvent.create({
        data: { attachmentId: id, userId: attachment.content.userId },
      });
      return { id, processingStatus: DocumentProcessingStatus.PENDING };
    });
  }

  async findChunksForUser(userId: string, attachmentId: string) {
    return this.prisma.documentChunk.findMany({
      where: {
        attachmentId,
        attachment: {
          scanState: 'CLEAN',
          content: { ...workspaceScope(userId), deletedAt: null },
        },
      },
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

  async findVisualForUser(
    userId: string,
    id: string,
    variant: 'thumbnail' | 'preview',
  ) {
    const source = await this.prisma.attachment.findFirst({
      where: {
        id,
        scanState: 'CLEAN',
        content: { ...workspaceScope(userId), deletedAt: null },
      },
      select: {
        scanDigest: true,
        visualPreview: { select: { sourceDigest: true, [variant]: true } },
      },
    });
    const visual = source?.visualPreview;
    if (!visual || visual.sourceDigest !== source?.scanDigest) return null;
    return visual[variant] ?? null;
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
        content: { ...workspaceScope(userId), deletedAt: null },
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
        content: { ...workspaceScope(userId), deletedAt: null },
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
        content: { ...workspaceScope(userId), deletedAt: null },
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
        content: { ...workspaceScope(userId), deletedAt: null },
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
        where: { id, content: { ...workspaceScope(userId), deletedAt: null } },
        select: { contentId: true },
      });
      const scoped = this.throwIfNotFound(
        existing,
        `Attachment '${id}' not found`,
      );
      const owner = await lockVersionedContent(
        transaction,
        userId,
        scoped.contentId,
      );
      await captureContentVersion(transaction, owner, userId);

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
      await this.enqueue(transaction, id, owner.userId);
      return attachment;
    });
  }

  /**
   * Delete attachment.
   */
  async delete(userId: string, id: string): Promise<Attachment> {
    return this.prisma.$transaction(async (transaction) => {
      const where = {
        id,
        content: { ...workspaceScope(userId), deletedAt: null },
      };
      const existing = await transaction.attachment.findFirst({
        where,
        select: {
          content: { select: { id: true, workspaceId: true, userId: true } },
        },
      });
      const scoped = this.throwIfNotFound(
        existing,
        `Attachment '${id}' not found`,
      );
      const owner = await lockVersionedContent(
        transaction,
        userId,
        scoped.content.id,
      );
      await captureContentVersion(transaction, owner, userId);

      const attachment = await transaction.attachment.delete({ where });
      await scheduleUnreferencedObject(transaction, attachment);
      await this.enqueue(
        transaction,
        id,
        owner.userId,
        SearchOutboxOperation.DELETE,
      );
      await recordWorkspaceActivity(
        transaction,
        owner,
        userId,
        'ATTACHMENT_REMOVED',
      );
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

  async reserveUploadCleanup(
    key: string,
    upload?: {
      userId: string;
      contentId: string;
      size: number;
      limit: AttachmentQuota;
    },
  ): Promise<void> {
    // Leave a grace period after the object storage request's deadline.
    await this.prisma.$transaction(async (tx) => {
      const data = { key, availableAt: new Date(Date.now() + 15 * 60_000) };
      if (!upload) {
        await tx.managedObjectDeletion.create({ data });
        return;
      }
      const content = await lockVersionedContent(
        tx,
        upload.userId,
        upload.contentId,
      );
      await reserveDocumentQuota(
        tx,
        content.workspaceId,
        upload.limit,
        upload.size,
      );
      await tx.managedObjectDeletion.create({
        data: {
          ...data,
          quotaWorkspaceId: content.workspaceId,
          reservedBytes: upload.size,
        },
      });
    });
  }

  async quotaUsage(userId: string, limit: AttachmentQuota) {
    const selected = await this.prisma.workspace.findFirst({
      where: workspaceSelection(userId),
      select: { id: true, organizationId: true },
    });
    const workspace = this.throwIfNotFound(selected, 'Workspace not found');
    const usage = await attachmentUsage(
      this.prisma,
      workspace.id,
      new Date(),
      workspace.organizationId,
    );
    return {
      ...(await effectiveAttachmentQuota(
        this.prisma,
        workspace.organizationId,
        limit,
      )),
      ...usage,
    };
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
        ...workspaceScope(userId),
        deletedAt: null,
      },
    });

    return this.throwIfNotFound(content, `Content '${contentId}' not found`);
  }
}
