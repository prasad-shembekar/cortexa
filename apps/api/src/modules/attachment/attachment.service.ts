import { BadRequestException, Injectable } from '@nestjs/common';

import { Attachment, StorageProvider } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { IdService } from '../../common/id';
import { SearchIndexService } from '../search/search-index.service';
import { DocumentProcessingService } from '../document-processing/document-processing.service';

import { AttachmentRepository } from './attachment.repository';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { QueryAttachmentDto } from './dto/query-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';
import { UploadAttachmentDto } from './dto/upload-attachment.dto';

const MAX_FILE_SIZE = 100 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  // PDF
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',

  // Images
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',

  // Video
  'video/mp4',
  'video/webm',
  'video/quicktime',

  // Audio
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/ogg',
]);

@Injectable()
export class AttachmentService {
  constructor(
    private readonly attachmentRepository: AttachmentRepository,

    private readonly idService: IdService,

    private readonly cloudflareR2Service: CloudflareR2Service,

    private readonly searchIndexService: SearchIndexService,

    private readonly documentProcessingService: DocumentProcessingService,

    private readonly logger: LoggerService,
  ) {}

  /**
   * Create attachment metadata.
   */
  async create(userId: string, dto: CreateAttachmentDto): Promise<Attachment> {
    this.logger.info('Creating attachment', {
      userId,
      contentId: dto.contentId,
    });

    const attachment = await this.attachmentRepository.create(
      userId,
      this.idService.generate(),
      dto,
    );

    await this.searchIndexService.indexAttachment(attachment);

    return attachment;
  }

  /**
   * Retrieve all attachments for authenticated user.
   */
  async findAll(userId: string, query: QueryAttachmentDto) {
    this.logger.info('Fetching user attachments', {
      userId,
    });

    const [data, total] = await Promise.all([
      this.attachmentRepository.findManyForUser(userId, query.storageProvider),

      this.attachmentRepository.countForUser(userId, query.storageProvider),
    ]);

    return {
      data,
      meta: {
        total,
      },
    };
  }

  /**
   * Upload a file to Cloudflare R2
   * and persist attachment metadata.
   */
  async upload(
    userId: string,
    file: Express.Multer.File,
    dto: UploadAttachmentDto,
  ): Promise<Attachment> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    if (!dto.contentId) {
      throw new BadRequestException('Content id is required');
    }

    this.validateUploadedFile(file);
    await this.attachmentRepository.assertContentOwnership(
      userId,
      dto.contentId,
    );

    this.logger.info('Uploading attachment', {
      userId,
      contentId: dto.contentId,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });

    const attachmentId = this.idService.generate();

    const extension = this.getFileExtension(file.originalname);

    const safeExtension = extension ? `.${extension}` : '';

    const storageKey = [
      'attachments',
      userId,
      dto.contentId,
      `${attachmentId}${safeExtension}`,
    ].join('/');

    let persistedAttachment = false;
    let indexedAttachment = false;

    try {
      await this.cloudflareR2Service.upload(
        storageKey,
        file.buffer,
        file.mimetype,
      );

      const attachment = await this.attachmentRepository.createUploaded(
        userId,
        attachmentId,
        {
          contentId: dto.contentId,

          storageProvider: StorageProvider.CLOUDFLARE_R2,

          originalFileName: file.originalname,

          extension,

          path: storageKey,

          mimeType: file.mimetype,

          size: file.size,

          metadata: {
            uploadedBy: userId,
          },
        },
      );

      persistedAttachment = true;
      await this.searchIndexService.indexAttachment(attachment);
      indexedAttachment = true;
      await this.documentProcessingService.enqueue(attachment.id, userId);

      return attachment;
    } catch (error) {
      this.logger.error('Attachment upload failed', {
        userId,
        contentId: dto.contentId,
        fileName: file.originalname,
        storageKey,
        error,
      });

      if (indexedAttachment) {
        try {
          await this.searchIndexService.deleteAttachment(attachmentId);
        } catch (indexCleanupError) {
          this.logger.error('Failed to clean up attachment search index', {
            attachmentId,
            error: indexCleanupError,
          });
        }
      }
      if (persistedAttachment) {
        try {
          await this.attachmentRepository.delete(userId, attachmentId);
        } catch (recordCleanupError) {
          this.logger.error('Failed to clean up attachment metadata', {
            attachmentId,
            error: recordCleanupError,
          });
        }
      }

      try {
        await this.cloudflareR2Service.delete(storageKey);
      } catch (cleanupError) {
        this.logger.error('Failed to clean up R2 object', {
          storageKey,
          error: cleanupError,
        });
      }

      throw error;
    }
  }

  async findChunks(userId: string, id: string) {
    await this.attachmentRepository.findByIdForUser(userId, id);
    return this.attachmentRepository.findChunksForUser(userId, id);
  }

  /**
   * Retrieve attachment.
   */
  async findOne(userId: string, id: string): Promise<Attachment> {
    this.logger.info('Fetching attachment', {
      userId,
      attachmentId: id,
    });

    return this.attachmentRepository.findByIdForUser(userId, id);
  }

  /**
   * Retrieve content attachments.
   */
  async findByContent(
    userId: string,
    contentId: string,
    query: QueryAttachmentDto,
  ): Promise<Attachment[]> {
    this.logger.info('Fetching content attachments', {
      userId,
      contentId,
    });

    const attachments = await this.attachmentRepository.findByContentForUser(
      userId,
      contentId,
    );

    if (!query.storageProvider) {
      return attachments;
    }

    return attachments.filter(
      (attachment) => attachment.storageProvider === query.storageProvider,
    );
  }

  /**
   * Update attachment.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateAttachmentDto,
  ): Promise<Attachment> {
    this.logger.info('Updating attachment', {
      userId,
      attachmentId: id,
    });

    const attachment = await this.attachmentRepository.update(userId, id, dto);

    await this.searchIndexService.indexAttachment(attachment);

    return attachment;
  }

  /**
   * Delete attachment and its cloud object.
   */
  async delete(userId: string, id: string): Promise<Attachment> {
    this.logger.info('Deleting attachment', {
      userId,
      attachmentId: id,
    });

    const attachment = await this.attachmentRepository.findByIdForUser(
      userId,
      id,
    );

    if (attachment.storageProvider === StorageProvider.CLOUDFLARE_R2) {
      await this.cloudflareR2Service.delete(attachment.path);
    }

    const deletedAttachment = await this.attachmentRepository.delete(
      userId,
      id,
    );

    await this.searchIndexService.deleteAttachment(id);

    return deletedAttachment;
  }

  /**
   * Validate uploaded file before
   * sending anything to object storage.
   */
  private validateUploadedFile(file: Express.Multer.File): void {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File must be smaller than 100 MB.');
    }
  }

  /**
   * Extract a normalized file extension.
   */
  private getFileExtension(fileName: string): string {
    const lastDotIndex = fileName.lastIndexOf('.');

    if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) {
      return '';
    }

    return fileName.slice(lastDotIndex + 1).toLowerCase();
  }
}
