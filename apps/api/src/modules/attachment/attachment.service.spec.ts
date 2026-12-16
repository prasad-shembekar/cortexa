import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { StorageProvider } from '@prisma/client';

import { AttachmentService } from './attachment.service';
import { AttachmentRepository } from './attachment.repository';

import { IdService } from '../../common/id';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';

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
    reserveUploadCleanup: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const idService = {
    generate: jest.fn(),
  };

  const cloudflareR2Service = {
    upload: jest.fn(),
    delete: jest.fn(),
    download: jest.fn(),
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
          provide: ConfigService,
          useValue: new ConfigService({ UPLOAD_MAX_BYTES: 2048 }),
        },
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
          provide: LoggerService,
          useValue: logger,
        },
      ],
    }).compile();

    service = module.get<AttachmentService>(AttachmentService);
  });

  it('enforces the configured upload limit before writing to object storage', async () => {
    const file = {
      originalname: 'oversized.txt',
      mimetype: 'text/plain',
      size: 2049,
      buffer: Buffer.alloc(2049, 'a'),
    } as Express.Multer.File;
    await expect(
      service.upload('user-1', file, { contentId: 'item-1' }),
    ).rejects.toThrow('upload limit of 2048 bytes');
    expect(cloudflareR2Service.upload).not.toHaveBeenCalled();
  });

  it('blocks quarantined bytes and releases only the exact clean object', async () => {
    const attachment = {
      id: 'attachment-1',
      contentId: 'content-1',
      extension: 'txt',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/user-1/content-1/attachment-1.txt',
      scanState: 'QUARANTINED',
    };
    attachmentRepository.findByIdForUser.mockResolvedValue(attachment);
    await expect(service.download('user-1', attachment.id)).rejects.toThrow(
      ConflictException,
    );
    expect(cloudflareR2Service.download).not.toHaveBeenCalled();
    const safe = Buffer.from('scan-approved document');
    attachmentRepository.findByIdForUser.mockResolvedValue({
      ...attachment,
      scanState: 'CLEAN',
      scanDigest: createHash('sha256').update(safe).digest('hex'),
    });
    cloudflareR2Service.download
      .mockResolvedValueOnce(Buffer.from('different bytes'))
      .mockResolvedValueOnce(safe);
    await expect(service.download('user-1', attachment.id)).rejects.toThrow(
      /no longer matches/,
    );
    await expect(service.download('user-1', attachment.id)).resolves.toEqual(
      safe,
    );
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
        storageProvider: StorageProvider.LOCAL,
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
        expect.any(AbortSignal),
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
          cleanupReserved: true,
          metadata: {
            uploadedBy: userId,
          },
        }),
      );
      const uploadCalls = attachmentRepository.createUploaded.mock
        .calls as unknown as Array<[string, string, { checksum: string }]>;
      const persistedUpload = uploadCalls[0]?.[2];
      expect(persistedUpload.checksum).toMatch(/^[a-f0-9]{64}$/);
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

    it('reserves durable cleanup before upload and keeps it on persistence failure', async () => {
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

      expect(attachmentRepository.reserveUploadCleanup).toHaveBeenCalledWith(
        storageKey,
        {
          userId,
          contentId,
          size: file.size,
          limit: { maxBytes: 5 * 1024 ** 3, jobsPerDay: 250 },
        },
      );
      expect(
        attachmentRepository.reserveUploadCleanup.mock.invocationCallOrder[0],
      ).toBeLessThan(cloudflareR2Service.upload.mock.invocationCallOrder[0]);
      expect(cloudflareR2Service.delete).not.toHaveBeenCalled();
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

      expect(result).toEqual(attachment);
    });
  });

  describe('delete', () => {
    it('delegates deletion without contacting R2 in the request', async () => {
      const userId = 'user-1';
      const attachmentId = 'attachment-1';

      const attachment = {
        id: attachmentId,
        storageProvider: StorageProvider.CLOUDFLARE_R2,
        contentId: 'content-1',
        extension: 'pdf',
        path: 'attachments/user-1/content-1/attachment-1.pdf',
      };

      const deletedAttachment = {
        ...attachment,
      };

      attachmentRepository.delete.mockResolvedValue(deletedAttachment);

      const result = await service.delete(userId, attachmentId);

      expect(cloudflareR2Service.delete).not.toHaveBeenCalled();

      expect(attachmentRepository.delete).toHaveBeenCalledWith(
        userId,
        attachmentId,
      );

      expect(result).toEqual(deletedAttachment);
    });
  });
});
