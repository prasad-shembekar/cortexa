import { UnrecoverableError } from 'bullmq';
import { DocumentProcessingStatus, StorageProvider } from '@prisma/client';
import type { Job } from 'bullmq';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DocumentChunker } from './document-chunker';
import { DocumentProcessingProcessor } from './document-processing.processor';
import { DocumentTextExtractor } from './document-text-extractor';

describe('DocumentProcessingProcessor', () => {
  const prisma = {
    attachment: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const storage = { download: jest.fn() };
  const extractor = { extract: jest.fn() };
  const logger = {
    info: jest.fn(),
    error: jest.fn(),
  } as unknown as LoggerService;

  let processor: DocumentProcessingProcessor;

  const createJob = () =>
    ({
      data: { attachmentId: 'attachment-1', userId: 'user-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    }) as unknown as Job<{
      attachmentId: string;
      userId: string;
    }>;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = new DocumentProcessingProcessor(
      prisma as unknown as PrismaService,
      storage as unknown as CloudflareR2Service,
      extractor as unknown as DocumentTextExtractor,
      new DocumentChunker(),
      logger,
    );
  });

  it('rejects an object whose checksum differs from uploaded metadata', async () => {
    const bytes = Buffer.from('%PDF-1.7');
    prisma.attachment.findFirst.mockResolvedValue({
      id: 'attachment-1',
      contentId: 'content-1',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/source.pdf',
      mimeType: 'application/pdf',
      size: bytes.length,
      checksum: 'incorrect-checksum',
      processingStatus: DocumentProcessingStatus.PENDING,
    });
    prisma.attachment.update.mockResolvedValue({});
    storage.download.mockResolvedValue(bytes);

    await expect(processor.process(createJob())).rejects.toThrow(
      new UnrecoverableError(
        'Stored object checksum does not match the uploaded attachment metadata.',
      ),
    );

    expect(extractor.extract).not.toHaveBeenCalled();
    expect(prisma.attachment.update).toHaveBeenLastCalledWith({
      where: { id: 'attachment-1' },
      data: {
        processingStatus: DocumentProcessingStatus.FAILED,
        processingError:
          'Stored object checksum does not match the uploaded attachment metadata.',
      },
    });
  });

  it('persists chunk offsets and completes extraction atomically', async () => {
    const bytes = Buffer.from('source document');
    const transaction = {
      documentChunk: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      attachment: {
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma.attachment.findFirst.mockResolvedValue({
      id: 'attachment-1',
      contentId: 'content-1',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/source.txt',
      mimeType: 'text/plain',
      size: bytes.length,
      checksum: null,
      metadata: { uploadedBy: 'user-1' },
      processingStatus: DocumentProcessingStatus.PENDING,
    });
    prisma.attachment.update.mockResolvedValue({});
    prisma.$transaction.mockImplementation(async (callback) =>
      callback(transaction),
    );
    storage.download.mockResolvedValue(bytes);
    extractor.extract.mockResolvedValue({
      text: 'First sentence. Second sentence.',
      extractionMethod: 'plain-text',
    });

    await processor.process(createJob());

    expect(transaction.documentChunk.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          attachmentId: 'attachment-1',
          contentId: 'content-1',
          chunkIndex: 0,
          startOffset: expect.any(Number),
          endOffset: expect.any(Number),
        }),
      ]),
    });
    expect(transaction.attachment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'attachment-1' },
        data: expect.objectContaining({
          processingStatus: DocumentProcessingStatus.COMPLETED,
          processedAt: expect.any(Date),
          metadata: expect.objectContaining({ uploadedBy: 'user-1' }),
        }),
      }),
    );
  });
});
