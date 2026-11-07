import { EmbeddingOutboxStatus } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { EmbeddingProvider } from './embedding-provider.interface';
import { EmbeddingOutboxWorker } from './embedding-outbox.worker';

describe('EmbeddingOutboxWorker', () => {
  const findChunk = jest.fn();
  const updateEvent = jest.fn();
  const executeRaw = jest.fn();
  const prisma = {
    documentChunk: { findFirst: findChunk },
    embeddingOutboxEvent: { update: updateEvent },
    $executeRawUnsafe: executeRaw,
  };
  const provider: EmbeddingProvider = {
    providerName: 'test-provider',
    model: 'test-model',
    dimensions: 3,
    isConfigured: jest.fn(() => true),
    embed: jest.fn(),
  };
  const logger = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  } as unknown as LoggerService;

  let worker: EmbeddingOutboxWorker;
  const processEvent = (event: { id: string; chunkId: string; userId: string; attempts: number }) =>
    (worker as unknown as { processEvent: (value: typeof event) => Promise<void> }).processEvent(event);

  beforeEach(() => {
    jest.clearAllMocks();
    worker = new EmbeddingOutboxWorker(
      prisma as unknown as PrismaService,
      provider,
      logger,
    );
  });

  it('creates a tenant-scoped embedding and marks the event processed', async () => {
    findChunk.mockResolvedValue({ id: 'chunk-1', text: 'A source paragraph.' });
    (provider.embed as jest.Mock).mockResolvedValue([[0.1, 0.2, 0.3]]);
    executeRaw.mockResolvedValue(1);
    updateEvent.mockResolvedValue({});

    await processEvent({
      id: 'event-1',
      chunkId: 'chunk-1',
      userId: 'user-a',
      attempts: 1,
    });

    expect(findChunk).toHaveBeenCalledWith({
      where: {
        id: 'chunk-1',
        content: { userId: 'user-a', deletedAt: null },
      },
      select: { id: true, text: true },
    });
    expect(executeRaw).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("chunkId", "provider", "model")'),
      expect.any(String),
      'chunk-1',
      'user-a',
      'test-provider',
      'test-model',
      3,
      '[0.1,0.2,0.3]',
    );
    expect(updateEvent).toHaveBeenCalledWith({
      where: { id: 'event-1' },
      data: {
        status: EmbeddingOutboxStatus.PROCESSED,
        processedAt: expect.any(Date),
        lockedAt: null,
        lastError: null,
      },
    });
  });

  it('marks stale events processed when the owned chunk no longer exists', async () => {
    findChunk.mockResolvedValue(null);
    updateEvent.mockResolvedValue({});

    await processEvent({
      id: 'event-2',
      chunkId: 'deleted-chunk',
      userId: 'user-a',
      attempts: 1,
    });

    expect(provider.embed).not.toHaveBeenCalled();
    expect(executeRaw).not.toHaveBeenCalled();
    expect(updateEvent).toHaveBeenCalledWith({
      where: { id: 'event-2' },
      data: {
        status: EmbeddingOutboxStatus.PROCESSED,
        processedAt: expect.any(Date),
        lockedAt: null,
        lastError: null,
      },
    });
  });

  it('moves repeatedly failing events to the dead-letter state', async () => {
    findChunk.mockResolvedValue({ id: 'chunk-1', text: 'A source paragraph.' });
    (provider.embed as jest.Mock).mockRejectedValue(new Error('provider unavailable'));
    updateEvent.mockResolvedValue({});

    await processEvent({
      id: 'event-3',
      chunkId: 'chunk-1',
      userId: 'user-a',
      attempts: 12,
    });

    expect(updateEvent).toHaveBeenCalledWith({
      where: { id: 'event-3' },
      data: expect.objectContaining({
        status: EmbeddingOutboxStatus.DEAD_LETTER,
        lockedAt: null,
        lastError: 'provider unavailable',
      }),
    });
  });
});
