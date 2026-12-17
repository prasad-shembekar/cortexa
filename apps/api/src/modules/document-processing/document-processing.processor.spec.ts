import { UnrecoverableError } from 'bullmq';
import { DocumentProcessingStatus, StorageProvider } from '@prisma/client';
import type { Job } from 'bullmq';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DocumentChunker } from './document-chunker';
import { DocumentProcessingProcessor } from './document-processing.processor';
import { ClamAvScanner } from './clamav-scanner';

jest.mock('@nestjs/bullmq', () => ({
  Processor: () => () => undefined,
  WorkerHost: class WorkerHost {},
}));
import { DocumentTextExtractor } from './document-text-extractor';

interface ProcessingJobData {
  attachmentId: string;
  userId: string;
}

interface CreateManyArguments {
  data: Array<{
    attachmentId: string;
    contentId: string;
    chunkIndex: number;
    startOffset: number;
    endOffset: number;
  }>;
}

interface EmbeddingOutboxCreateManyArguments {
  data: Array<{
    chunkId: string;
    userId: string;
    provider: string;
    model: string;
  }>;
  skipDuplicates: boolean;
}

interface AttachmentUpdateArguments {
  where: { id: string };
  data: {
    processingStatus: DocumentProcessingStatus;
    processedAt?: Date;
    metadata?: Record<string, unknown>;
    processingError?: string;
  };
}

describe('DocumentProcessingProcessor', () => {
  const attachmentFindFirst = jest.fn();
  const attachmentUpdate = jest.fn();
  const transactionMock = jest.fn();
  const storageDownload = jest.fn();
  const extractorExtract = jest.fn();
  const chunkDeleteMany = jest.fn();
  const chunkCreateMany = jest.fn();
  const embeddingOutboxCreateMany = jest.fn();
  const transactionAttachmentUpdate = jest.fn();
  const transactionAttachmentUpdateMany = jest.fn();
  const versionFilesUpdate = jest.fn();
  const summaryUpdate = jest.fn();
  const archiveDelete = jest.fn<{ objectKey: string }[], unknown[]>();
  const archiveCleanup = jest.fn();
  const scan = jest.fn();
  const prisma = {
    attachment: {
      findFirst: attachmentFindFirst,
      update: attachmentUpdate,
    },
    $transaction: transactionMock,
  };
  const storage = { download: storageDownload };
  const extractor = { extract: extractorExtract };
  const embeddingProvider = {
    providerName: 'test-provider',
    model: 'test-model',
    dimensions: 1536,
    isConfigured: jest.fn(() => true),
    embed: jest.fn(),
  };
  const logger = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  } as unknown as LoggerService;

  let processor: DocumentProcessingProcessor;

  const createJob = () =>
    ({
      data: { attachmentId: 'attachment-1', userId: 'user-1' },
      attemptsMade: 0,
      opts: { attempts: 5 },
    }) as unknown as Job<ProcessingJobData>;

  beforeEach(() => {
    jest.clearAllMocks();
    archiveDelete.mockReturnValue([
      { objectKey: 'personal-archives/test.tar.gz' },
    ]);
    scan.mockResolvedValue('CLEAN');
    transactionAttachmentUpdateMany.mockResolvedValue({ count: 1 });
    transactionMock.mockImplementation(
      (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          $queryRaw: jest.fn(
            (query: TemplateStringsArray, ...filters: unknown[]) => {
              return query.join('').includes('DELETE FROM "PersonalArchive"')
                ? archiveDelete(...filters)
                : [];
            },
          ),
          content: {
            findUnique: jest
              .fn()
              .mockResolvedValue({ workspace: { ownerUserId: 'user-1' } }),
          },
          contentVersionFile: { updateMany: versionFilesUpdate },
          documentSummary: { updateMany: summaryUpdate },
          attachmentTagSuggestion: { deleteMany: jest.fn() },
          managedObjectDeletion: { upsert: archiveCleanup },
          documentChunk: {
            deleteMany: chunkDeleteMany,
            createMany: chunkCreateMany,
          },
          embeddingOutboxEvent: { createMany: embeddingOutboxCreateMany },
          attachment: {
            update: transactionAttachmentUpdate,
            updateMany: transactionAttachmentUpdateMany,
          },
        }),
    );
    processor = new DocumentProcessingProcessor(
      prisma as unknown as PrismaService,
      storage as unknown as CloudflareR2Service,
      extractor as unknown as DocumentTextExtractor,
      new DocumentChunker(),
      logger,
      embeddingProvider,
      { scan } as unknown as ClamAvScanner,
    );
  });

  it('rejects an object whose checksum differs from uploaded metadata', async () => {
    const bytes = Buffer.from('%PDF-1.7');
    attachmentFindFirst.mockResolvedValue({
      id: 'attachment-1',
      contentId: 'content-1',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/user-1/content-1/attachment-1.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      size: bytes.length,
      checksum: 'incorrect-checksum',
      processingStatus: DocumentProcessingStatus.PENDING,
    });
    attachmentUpdate.mockResolvedValue({});
    storageDownload.mockResolvedValue(bytes);

    await expect(processor.process(createJob())).rejects.toThrow(
      new UnrecoverableError(
        'Stored object checksum does not match the uploaded attachment metadata.',
      ),
    );

    expect(extractorExtract).not.toHaveBeenCalled();
    expect(attachmentUpdate).toHaveBeenLastCalledWith({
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
    chunkDeleteMany.mockResolvedValue({ count: 0 });
    chunkCreateMany.mockResolvedValue({ count: 2 });
    transactionAttachmentUpdate.mockResolvedValue({});
    embeddingOutboxCreateMany.mockResolvedValue({ count: 1 });
    attachmentFindFirst.mockResolvedValue({
      id: 'attachment-1',
      contentId: 'content-1',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/user-1/content-1/attachment-1.txt',
      extension: 'txt',
      mimeType: 'text/plain',
      size: bytes.length,
      checksum: null,
      metadata: { uploadedBy: 'user-1' },
      processingStatus: DocumentProcessingStatus.PENDING,
    });
    attachmentUpdate.mockResolvedValue({});
    storageDownload.mockResolvedValue(bytes);
    extractorExtract.mockResolvedValue({
      text: 'First sentence. Second sentence.',
      extractionMethod: 'plain-text',
    });

    await processor.process(createJob());

    const createManyCalls = chunkCreateMany.mock.calls as unknown as Array<
      [CreateManyArguments]
    >;
    const createManyArguments = createManyCalls[0]?.[0];
    expect(createManyArguments.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          attachmentId: 'attachment-1',
          contentId: 'content-1',
          chunkIndex: 0,
        }),
      ]),
    );
    expect(createManyArguments.data[0].startOffset).toEqual(expect.any(Number));
    expect(createManyArguments.data[0].endOffset).toEqual(expect.any(Number));
    const embeddingOutboxCalls = embeddingOutboxCreateMany.mock
      .calls as unknown as Array<[EmbeddingOutboxCreateManyArguments]>;
    const embeddingOutboxArguments = embeddingOutboxCalls[0]?.[0];
    expect(embeddingOutboxArguments?.skipDuplicates).toBe(true);
    expect(embeddingOutboxArguments?.data[0]).toMatchObject({
      chunkId: 'attachment-1-0',
      userId: 'user-1',
      provider: 'test-provider',
      model: 'test-model',
    });

    const attachmentUpdateCalls = transactionAttachmentUpdate.mock
      .calls as unknown as Array<[AttachmentUpdateArguments]>;
    const updateArguments = attachmentUpdateCalls[0]?.[0];
    expect(updateArguments.where).toEqual({ id: 'attachment-1' });
    expect(updateArguments.data.processingStatus).toBe(
      DocumentProcessingStatus.COMPLETED,
    );
    expect(updateArguments.data.processedAt).toBeInstanceOf(Date);
    expect(updateArguments.data.metadata?.uploadedBy).toBe('user-1');
  });

  it('quarantines a detected file without extracting or embedding text', async () => {
    const bytes = Buffer.from('scanner fixture');
    attachmentFindFirst.mockResolvedValue({
      id: 'attachment-1',
      contentId: 'content-1',
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: 'attachments/user-1/content-1/attachment-1.txt',
      extension: 'txt',
      mimeType: 'text/plain',
      size: bytes.length,
      checksum: null,
      processingStatus: DocumentProcessingStatus.PENDING,
    });
    storageDownload.mockResolvedValue(bytes);
    scan.mockResolvedValue('QUARANTINED');
    await expect(processor.process(createJob())).resolves.toBeUndefined();
    expect(extractorExtract).not.toHaveBeenCalled();
    expect(embeddingOutboxCreateMany).not.toHaveBeenCalled();
    expect(versionFilesUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          storageKey: 'attachments/user-1/content-1/attachment-1.txt',
          quarantinedAt: null,
        },
      }),
    );
    const calls = versionFilesUpdate.mock.calls as [
      { data: { quarantinedAt: Date } },
    ][];
    expect(calls[0][0].data.quarantinedAt).toBeInstanceOf(Date);
    expect(archiveDelete).toHaveBeenCalledWith(
      expect.objectContaining({ values: ['user-1'] }),
      expect.objectContaining({ values: [null] }),
    );
    expect(archiveCleanup).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: 'personal-archives/test.tar.gz' },
      }),
    );
    expect(summaryUpdate).toHaveBeenCalledWith({
      where: { contentId: 'content-1' },
      data: { answer: null },
    });
    const verdicts = transactionAttachmentUpdateMany.mock.calls as Array<
      [{ data: { quarantinedAt?: Date } }]
    >;
    const quarantinedAt = verdicts.at(-1)?.[0].data.quarantinedAt;
    expect(quarantinedAt).toBeInstanceOf(Date);
    expect(transactionAttachmentUpdateMany).toHaveBeenCalledWith({
      where: { id: 'attachment-1', scanState: { not: 'QUARANTINED' } },
      data: {
        scanState: 'QUARANTINED',
        scanDigest: null,
        classification: null,
        classificationOverride: null,
        tagSuggestionDigest: null,
        quarantinedAt,
        processingStatus: DocumentProcessingStatus.FAILED,
        processingError:
          'The attachment was quarantined by the malware scanner.',
        processedAt: null,
      },
    });
  });
});
