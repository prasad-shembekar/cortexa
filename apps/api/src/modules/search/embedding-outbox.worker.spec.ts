import { EmbeddingOutboxStatus } from '@prisma/client';
import { HttpException } from '@nestjs/common';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { EmbeddingProvider } from './embedding-provider.interface';
import { EmbeddingOutboxWorker } from './embedding-outbox.worker';

interface UpdateEventArguments {
  where: { id: string };
  data: {
    status: EmbeddingOutboxStatus;
    processedAt?: Date;
    lockedAt: null;
    lastError: string | null;
  };
}

describe('EmbeddingOutboxWorker', () => {
  const findChunk = jest.fn();
  const updateEvent = jest.fn();
  const updateEvents = jest.fn();
  const executeRaw = jest.fn();
  const embedMock = jest.fn();
  const prisma = {
    documentChunk: { findFirst: findChunk },
    embeddingOutboxEvent: { update: updateEvent, updateMany: updateEvents },
    $executeRaw: executeRaw,
  };
  const provider: EmbeddingProvider = {
    providerName: 'test-provider',
    model: 'test-model',
    dimensions: 3,
    isConfigured: jest.fn(() => true),
    embed: embedMock,
  };
  const logger = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  } as unknown as LoggerService;

  let worker: EmbeddingOutboxWorker;

  const processEvent = (event: {
    id: string;
    chunkId: string;
    userId: string;
    attempts: number;
  }) =>
    (
      worker as unknown as {
        processEvent: (value: typeof event) => Promise<void>;
      }
    ).processEvent(event);

  const updateEventCalls = () =>
    updateEvent.mock.calls as unknown as Array<[UpdateEventArguments]>;

  beforeEach(() => {
    jest.clearAllMocks();
    worker = new EmbeddingOutboxWorker(
      prisma as unknown as PrismaService,
      provider,
      logger,
    );
  });

  it('creates a tenant-scoped embedding and marks the event processed', async () => {
    findChunk.mockResolvedValue({
      id: 'chunk-1',
      text: 'A source paragraph.',
      content: { workspaceId: 'team-a' },
    });
    embedMock.mockResolvedValue([[0.1, 0.2, 0.3]]);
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
        attachment: { scanState: 'CLEAN' },
        content: {
          userId: 'user-a',
          deletedAt: null,
          workspace: {
            OR: [
              { organization: { deletionRequestedAt: null } },
              { ownerUser: { deletedAt: null } },
            ],
          },
        },
      },
      select: {
        id: true,
        text: true,
        content: { select: { workspaceId: true } },
      },
    });
    expect(embedMock).toHaveBeenCalledWith(['A source paragraph.'], {
      workspaceId: 'team-a',
    });
    expect(executeRaw).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.stringContaining('ON CONFLICT ("chunkId", "provider", "model")'),
      ]),
      expect.any(String),
      'chunk-1',
      'user-a',
      'test-provider',
      'test-model',
      3,
      '[0.1,0.2,0.3]',
    );
    expect(updateEventCalls()[0]?.[0]).toMatchObject({
      where: { id: 'event-1' },
      data: {
        status: EmbeddingOutboxStatus.PROCESSED,
        lockedAt: null,
        lastError: null,
      },
    });
    expect(updateEventCalls()[0]?.[0].data.processedAt).toBeInstanceOf(Date);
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

    expect(embedMock).not.toHaveBeenCalled();
    expect(executeRaw).not.toHaveBeenCalled();
    expect(updateEventCalls()[0]?.[0]).toMatchObject({
      where: { id: 'event-2' },
      data: {
        status: EmbeddingOutboxStatus.PROCESSED,
        lockedAt: null,
        lastError: null,
      },
    });
  });

  it('moves repeatedly failing events to the dead-letter state', async () => {
    findChunk.mockResolvedValue({
      id: 'chunk-1',
      text: 'A source paragraph.',
      content: { workspaceId: 'team-a' },
    });
    embedMock.mockRejectedValue(new Error('provider unavailable'));
    updateEvent.mockResolvedValue({});

    await processEvent({
      id: 'event-3',
      chunkId: 'chunk-1',
      userId: 'user-a',
      attempts: 12,
    });

    expect(updateEventCalls()[0]?.[0]).toMatchObject({
      where: { id: 'event-3' },
      data: {
        status: EmbeddingOutboxStatus.DEAD_LETTER,
        lockedAt: null,
        lastError: 'provider unavailable',
      },
    });
  });

  it('defers quota-limited indexing without consuming its retry budget', async () => {
    findChunk.mockResolvedValue({
      id: 'chunk-1',
      text: 'A source paragraph.',
      content: { workspaceId: 'team-a' },
    });
    embedMock.mockRejectedValue(new HttpException('Token limit', 429));
    await processEvent({
      id: 'event-4',
      chunkId: 'chunk-1',
      userId: 'user-a',
      attempts: 12,
    });
    const [update] = (updateEvents.mock.calls[0] ?? []) as unknown[];
    expect(update).toMatchObject({
      where: {
        id: 'event-4',
        status: EmbeddingOutboxStatus.PROCESSING,
        attempts: 12,
      },
      data: {
        status: EmbeddingOutboxStatus.PENDING,
        attempts: { decrement: 1 },
      },
    });
    expect(updateEvent).not.toHaveBeenCalled();
  });
});
