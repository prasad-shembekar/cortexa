import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { StorageProvider } from '@prisma/client';

import { AttachmentService } from './attachment.service';
import { AttachmentRepository } from './attachment.repository';

import { IdService } from '../../common/id';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { SearchIndexService } from '../search/search-index.service';
import { DocumentProcessingService } from '../document-processing/document-processing.service';

import { LoggerService } from '../../common/logger/logger.service';

import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { UploadAttachmentDto } from './dto/upload-attachment.dto';
import { UpdateAttachmentDto } from './dto/update-attachment.dto';

describe('AttachmentService', () => {
  let service: AttachmentService;

  const attachmentRepository = {
    create: jest.fn(),
    createUploaded: jest.fn(),
    findByIdForUser: jest.fn(),
    findByContentForUser: jest.fn(),
    findChunksForUser: jest.fn(),
    assertContentOwnership: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const idService = {
    generate: jest.fn(),
  };

  const cloudflareR2Service = {
    upload: jest.fn(),
    delete: jest.fn(),
  };

  const documentProcessingService = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  };

  const searchIndexService = {
    indexAttachment: jest.fn(),
    deleteAttachment: jest.fn(),
  };

  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    attachmentRepository.assertContentOwnership.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttachmentService,
        {
          provide: AttachmentRepository,
          useValue: attachmentRepository,
        },
        {
          provide: IdService,
          useValue: idService,
        },
        {
          provide: CloudflareR2Service,
          useValue: cloudflareR2Service,
        },
        {
          provide: SearchIndexService,
          useValue: searchIndexService,
        },
        {
          provide: DocumentProcessingService,
          useValue: documentProcessingService,
        },
        {
          provide: LoggerService,
          useValue: logger,
        },
      ],
    }).compile();

    service = module.get<AttachmentService>(AttachmentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create and index attachment', async () => {
      const userId = 'user-1';
      const attachmentId = 'attachment-1';

      const dto: CreateAttachmentDto = {
        contentId: 'content-1',
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        originalFileName: 'resume.pdf',
        extension: 'pdf',
        path: 'attachments/resume.pdf',
        mimeType: 'application/pdf',
        size: 1000,
      };

      const attachment = {
        id: attachmentId,
        contentId: dto.contentId,
        originalFileName: dto.originalFileName,
      };

      idService.generate.mockReturnValue(attachmentId);
      attachmentRepository.create.mockResolvedValue(attachment);

      const result = await service.create(userId, dto);

      expect(idService.generate).toHaveBeenCalledTimes(1);

      expect(attachmentRepository.create).toHaveBeenCalledWith(
        userId,
        attachmentId,
        dto,
      );

      expect(searchIndexService.indexAttachment).toHaveBeenCalledWith(
        attachment,
      );

      expect(result).toEqual(attachment);
    });
  });

  describe('upload', () => {
    it('should upload file, persist metadata, and index attachment', async () => {
      const userId = 'user-1';
      const contentId = 'content-1';
      const attachmentId = 'attachment-1';

      const file = {
        originalname: 'resume.PDF',
        mimetype: 'application/pdf',
        size: 1234,
        buffer: Buffer.from('%PDF-1.7\nvalid test PDF payload'),
      } as Express.Multer.File;

      const dto: UploadAttachmentDto = {
        contentId,
      };

      const attachment = {
        id: attachmentId,
        contentId,
        originalFileName: 'resume.PDF',
        extension: 'pdf',
        path: `attachments/${userId}/${contentId}/${attachmentId}.pdf`,
        mimeType: 'application/pdf',
        size: 1234,
      };

      idService.generate.mockReturnValue(attachmentId);

      cloudflareR2Service.upload.mockResolvedValue(undefined);

      attachmentRepository.createUploaded.mockResolvedValue(attachment);

      const result = await service.upload(userId, file, dto);

      expect(attachmentRepository.assertContentOwnership).toHaveBeenCalledWith(
        userId,
        contentId,
      );
      expect(idService.generate).toHaveBeenCalledTimes(1);

      expect(cloudflareR2Service.upload).toHaveBeenCalledWith(
        `attachments/${userId}/${contentId}/${attachmentId}.pdf`,
        file.buffer,
        file.mimetype,
      );

      expect(attachmentRepository.createUploaded).toHaveBeenCalledWith(
        userId,
        attachmentId,
        expect.objectContaining({
          contentId,
          storageProvider: StorageProvider.CLOUDFLARE_R2,
          originalFileName: 'resume.PDF',
          extension: 'pdf',
          path: `attachments/${userId}/${contentId}/${attachmentId}.pdf`,
          mimeType: 'application/pdf',
          size: 1234,
          metadata: {
            uploadedBy: userId,
          },
        }),
      );

      expect(searchIndexService.indexAttachment).toHaveBeenCalledWith(
        attachment,
      );
      expect(documentProcessingService.enqueue).toHaveBeenCalledWith(
        attachmentId,
        userId,
      );

      expect(result).toEqual(attachment);
    });

    it('should reject a file whose bytes do not match its declared MIME type', async () => {
      const file = {
        originalname: 'resume.pdf',
        mimetype: 'application/pdf',
        size: 4,
        buffer: Buffer.from('MZ!!'),
      } as Express.Multer.File;

      await expect(
        service.upload('user-1', file, { contentId: 'content-1' }),
      ).rejects.toThrow(
        new BadRequestException(
          'File content does not match the declared file type.',
        ),
      );

      expect(
        attachmentRepository.assertContentOwnership,
      ).not.toHaveBeenCalled();
      expect(cloudflareR2Service.upload).not.toHaveBeenCalled();
    });

    it('should reject upload when file is missing', async () => {
      await expect(
        service.upload('user-1', undefined as unknown as Express.Multer.File, {
          contentId: 'content-1',
        } satisfies UploadAttachmentDto),
      ).rejects.toThrow(new BadRequestException('File is required'));

      expect(cloudflareR2Service.upload).not.toHaveBeenCalled();
      expect(attachmentRepository.createUploaded).not.toHaveBeenCalled();
    });

    it('should reject a foreign content id before uploading to object storage', async () => {
      const file = {
        originalname: 'resume.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('%PDF-1.7\nvalid test PDF payload'),
      } as Express.Multer.File;

      attachmentRepository.assertContentOwnership.mockRejectedValue(
        new Error('Content not found'),
      );

      await expect(
        service.upload('user-a', file, {
          contentId: 'content-owned-by-user-b',
        }),
      ).rejects.toThrow('Content not found');

      expect(cloudflareR2Service.upload).not.toHaveBeenCalled();
      expect(attachmentRepository.createUploaded).not.toHaveBeenCalled();
    });

    it('should reject upload when content id is missing', async () => {
      const file = {
        originalname: 'resume.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('%PDF-1.7\nvalid test PDF payload'),
      } as Express.Multer.File;

      const dto: UploadAttachmentDto = {
        contentId: '',
      };

      await expect(service.upload('user-1', file, dto)).rejects.toThrow(
        new BadRequestException('Content id is required'),
      );

      expect(cloudflareR2Service.upload).not.toHaveBeenCalled();
      expect(attachmentRepository.createUploaded).not.toHaveBeenCalled();
    });

    it('should delete uploaded object when persistence fails', async () => {
      const userId = 'user-1';
      const contentId = 'content-1';
      const attachmentId = 'attachment-1';

      const file = {
        originalname: 'resume.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('%PDF-1.7\nvalid test PDF payload'),
      } as Express.Multer.File;

      const storageKey = `attachments/${userId}/${contentId}/${attachmentId}.pdf`;

      idService.generate.mockReturnValue(attachmentId);

      cloudflareR2Service.upload.mockResolvedValue(undefined);

      const error = new Error('Database failure');

      attachmentRepository.createUploaded.mockRejectedValue(error);

      await expect(
        service.upload(userId, file, {
          contentId,
        } satisfies UploadAttachmentDto),
      ).rejects.toThrow(error);

      expect(cloudflareR2Service.delete).toHaveBeenCalledWith(storageKey);

      expect(searchIndexService.indexAttachment).not.toHaveBeenCalled();
    });
  });

  describe('findChunks', () => {
    it('verifies attachment ownership before returning extracted chunks', async () => {
      const attachment = { id: 'attachment-1' };
      const chunks = [{ id: 'chunk-1', chunkIndex: 0, text: 'private text' }];
      attachmentRepository.findByIdForUser.mockResolvedValue(attachment);
      attachmentRepository.findChunksForUser.mockResolvedValue(chunks);

      await expect(
        service.findChunks('user-1', 'attachment-1'),
      ).resolves.toEqual(chunks);
      expect(attachmentRepository.findByIdForUser).toHaveBeenCalledWith(
        'user-1',
        'attachment-1',
      );
      expect(attachmentRepository.findChunksForUser).toHaveBeenCalledWith(
        'user-1',
        'attachment-1',
      );
    });
  });

  describe('update', () => {
    it('should update and re-index attachment', async () => {
      const userId = 'user-1';
      const attachmentId = 'attachment-1';

      const dto: UpdateAttachmentDto = {
        originalFileName: 'updated-resume.pdf',
      };

      const attachment = {
        id: attachmentId,
        originalFileName: 'updated-resume.pdf',
      };

      attachmentRepository.update.mockResolvedValue(attachment);

      const result = await service.update(userId, attachmentId, dto);

      expect(attachmentRepository.update).toHaveBeenCalledWith(
        userId,
        attachmentId,
        dto,
      );

      expect(searchIndexService.indexAttachment).toHaveBeenCalledWith(
        attachment,
      );

      expect(result).toEqual(attachment);
    });
  });

  describe('delete', () => {
    it('should delete R2 object, database record, and search index', async () => {
      const userId = 'user-1';
      const attachmentId = 'attachment-1';

      const attachment = {
        id: attachmentId,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        path: 'attachments/user-1/content-1/attachment-1.pdf',
      };

      const deletedAttachment = {
        ...attachment,
      };

      attachmentRepository.findByIdForUser.mockResolvedValue(attachment);

      cloudflareR2Service.delete.mockResolvedValue(undefined);

      attachmentRepository.delete.mockResolvedValue(deletedAttachment);

      const result = await service.delete(userId, attachmentId);

      expect(attachmentRepository.findByIdForUser).toHaveBeenCalledWith(
        userId,
        attachmentId,
      );

      expect(cloudflareR2Service.delete).toHaveBeenCalledWith(attachment.path);

      expect(attachmentRepository.delete).toHaveBeenCalledWith(
        userId,
        attachmentId,
      );

      expect(searchIndexService.deleteAttachment).toHaveBeenCalledWith(
        attachmentId,
      );

      expect(result).toEqual(deletedAttachment);
    });
  });
});
