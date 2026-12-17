import { createHash } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { Attachment, StorageProvider } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { IdService } from '../../common/id';

import { AttachmentRepository } from './attachment.repository';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { QueryAttachmentDto } from './dto/query-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';
import { UploadAttachmentDto } from './dto/upload-attachment.dto';
import { isManagedObject } from './managed-object';
import { attachmentQuota } from './attachment-quota';

const MAX_FILE_SIZE = 100 * 1024 * 1024;
export type AttachmentUpload = Pick<
  Express.Multer.File,
  'originalname' | 'mimetype' | 'size' | 'buffer'
>;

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

    private readonly logger: LoggerService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  /**
   * Create attachment metadata.
   */
  async create(userId: string, dto: CreateAttachmentDto): Promise<Attachment> {
    if (dto.storageProvider === StorageProvider.CLOUDFLARE_R2) {
      throw new BadRequestException(
        'Use the upload endpoint to attach a storage object.',
      );
    }
    this.logger.info('Creating attachment', {
      userId,
      contentId: dto.contentId,
    });

    const attachment = await this.attachmentRepository.create(
      userId,
      this.idService.generate(),
      dto,
    );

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
    file: AttachmentUpload,
    dto: UploadAttachmentDto,
    batchUpload?: { batchId: string; position: number; lease: string },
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

    await this.attachmentRepository.reserveUploadCleanup(storageKey, {
      userId,
      contentId: dto.contentId,
      size: file.size,
      limit: attachmentQuota(this.config),
    });
    try {
      await this.cloudflareR2Service.upload(
        storageKey,
        file.buffer,
        file.mimetype,
        AbortSignal.timeout(120_000),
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

          checksum: createHash('sha256').update(file.buffer).digest('hex'),
          cleanupReserved: true,
          batchUpload,

          metadata: {
            uploadedBy: userId,
          },
        },
      );

      return attachment;
    } catch (error) {
      this.logger.error('Attachment upload failed', {
        userId,
        contentId: dto.contentId,
        fileName: file.originalname,
        storageKey,
        error,
      });

      throw error;
    }
  }

  async download(userId: string, id: string) {
    const attachment = await this.attachmentRepository.findByIdForUser(
      userId,
      id,
    );
    if (!isManagedObject(attachment)) {
      throw new NotFoundException(
        'Download is unavailable for this attachment.',
      );
    }
    if (attachment.scanState !== 'CLEAN') {
      throw new ConflictException(
        'The attachment has not been released by the malware scanner.',
      );
    }
    const bytes = await this.cloudflareR2Service.download(attachment.path);
    if (
      createHash('sha256').update(bytes).digest('hex') !== attachment.scanDigest
    ) {
      throw new ConflictException(
        'The stored file no longer matches the approved scan.',
      );
    }
    return bytes;
  }

  async visual(userId: string, id: string, variant: string) {
    if (variant !== 'thumbnail' && variant !== 'preview')
      throw new NotFoundException('Visual preview is unavailable.');
    const bytes = await this.attachmentRepository.findVisualForUser(
      userId,
      id,
      variant,
    );
    if (!bytes) throw new NotFoundException('Visual preview is unavailable.');
    return Buffer.from(bytes);
  }

  async retryProcessing(userId: string, id: string) {
    const attachment = await this.attachmentRepository.findByIdForUser(
      userId,
      id,
    );
    if (
      !isManagedObject(attachment) ||
      attachment.scanState === 'QUARANTINED'
    ) {
      throw new BadRequestException('Only uploaded files can be processed.');
    }
    return this.attachmentRepository.retryProcessing(
      userId,
      id,
      attachmentQuota(this.config),
    );
  }

  quotaUsage(userId: string) {
    return this.attachmentRepository.quotaUsage(
      userId,
      attachmentQuota(this.config),
    );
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

    return this.attachmentRepository.delete(userId, id);
  }

  /**
   * Validate uploaded file before
   * sending anything to object storage.
   */
  validateUploadedFile(file: AttachmentUpload): void {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }

    const maximum =
      this.config?.get<number>('UPLOAD_MAX_BYTES', MAX_FILE_SIZE) ??
      MAX_FILE_SIZE;
    if (file.size > maximum) {
      throw new BadRequestException(
        `File exceeds the upload limit of ${maximum} bytes.`,
      );
    }

    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException('Uploaded file is empty or invalid.');
    }

    const bytes = file.buffer;
    const startsWith = (...signature: number[]) =>
      signature.every((byte, index) => bytes[index] === byte);
    const asciiAt = (value: string, offset = 0) =>
      bytes.subarray(offset, offset + value.length).toString('ascii') === value;

    let signatureMatches = false;

    switch (file.mimetype) {
      case 'application/pdf':
        signatureMatches = asciiAt('%PDF-');
        break;
      case 'image/jpeg':
        signatureMatches = startsWith(0xff, 0xd8, 0xff);
        break;
      case 'image/png':
        signatureMatches = startsWith(
          0x89,
          0x50,
          0x4e,
          0x47,
          0x0d,
          0x0a,
          0x1a,
          0x0a,
        );
        break;
      case 'image/gif':
        signatureMatches = asciiAt('GIF87a') || asciiAt('GIF89a');
        break;
      case 'image/webp':
        signatureMatches = asciiAt('RIFF') && asciiAt('WEBP', 8);
        break;
      case 'video/mp4':
        signatureMatches = asciiAt('ftyp', 4);
        break;
      case 'video/quicktime':
        signatureMatches = asciiAt('ftypqt', 4);
        break;
      case 'video/webm':
        signatureMatches = startsWith(0x1a, 0x45, 0xdf, 0xa3);
        break;
      case 'audio/wav':
      case 'audio/x-wav':
        signatureMatches = asciiAt('RIFF') && asciiAt('WAVE', 8);
        break;
      case 'audio/ogg':
        signatureMatches = asciiAt('OggS');
        break;
      case 'audio/mpeg':
        signatureMatches =
          asciiAt('ID3') || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
        break;
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        signatureMatches = startsWith(0x50, 0x4b, 0x03, 0x04);
        break;
      case 'text/plain':
      case 'text/markdown':
      case 'text/csv':
      case 'application/json': {
        const text = bytes.toString('utf8');
        const hasInvalidUtf8 = text.includes('\uFFFD');
        const hasBinaryNull = bytes.includes(0);
        if (!hasInvalidUtf8 && !hasBinaryNull) {
          if (file.mimetype === 'application/json') {
            try {
              JSON.parse(text);
              signatureMatches = true;
            } catch {
              signatureMatches = false;
            }
          } else {
            signatureMatches = true;
          }
        }
        break;
      }
      default:
        signatureMatches = false;
    }

    if (!signatureMatches) {
      throw new BadRequestException(
        'File content does not match the declared file type.',
      );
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

    const extension = fileName.slice(lastDotIndex + 1).toLowerCase();
    return /^[a-z0-9]{1,12}$/.test(extension) ? extension : '';
  }
}
