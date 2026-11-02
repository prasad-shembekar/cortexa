import { DocumentProcessingOutboxStatus } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DocumentProcessingOutboxDispatcher } from './document-processing-outbox.dispatcher';

interface DispatcherInternals {
  dispatch(event: {
    id: string;
    attachmentId: string;
    userId: string;
    attempts: number;
  }): Promise<void>;
}

describe('DocumentProcessingOutboxDispatcher', () => {
  const prisma = {
    documentProcessingOutboxEvent: {
      updateMany: jest.fn(),
    },
  };
  const queue = { add: jest.fn() };
  const logger = {
    error: jest.fn(),
  } as unknown as LoggerService;

  let dispatcher: DocumentProcessingOutboxDispatcher;

  beforeEach(() => {
    jest.clearAllMocks();
    dispatcher = new DocumentProcessingOutboxDispatcher(
      prisma as unknown as PrismaService,
      queue as never,
      logger,
    );
  });

  it('publishes an event to BullMQ with a deterministic job id', async () => {
    queue.add.mockResolvedValue({ id: 'attachment-1' });
    const event = {
      id: 'event-1',
      attachmentId: 'attachment-1',
      userId: 'user-1',
      attempts: 1,
    };

    await (dispatcher as unknown as DispatcherInternals).dispatch(event);

    expect(queue.add).toHaveBeenCalledWith(
      'extract-document',
      { attachmentId: 'attachment-1', userId: 'user-1' },
      expect.objectContaining({
        jobId: 'attachment-1-event-1',
        attempts: 5,
      }),
    );
    expect(prisma.documentProcessingOutboxEvent.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'event-1',
        status: DocumentProcessingOutboxStatus.PROCESSING,
      },
      data: expect.objectContaining({
        status: DocumentProcessingOutboxStatus.DISPATCHED,
        lockedAt: null,
      }),
    });
  });

  it('schedules retry when Redis publication fails', async () => {
    queue.add.mockRejectedValue(new Error('Redis unavailable'));

    await (dispatcher as unknown as DispatcherInternals).dispatch({
      id: 'event-2',
      attachmentId: 'attachment-2',
      userId: 'user-1',
      attempts: 2,
    });

    expect(prisma.documentProcessingOutboxEvent.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'event-2',
        status: DocumentProcessingOutboxStatus.PROCESSING,
      },
      data: expect.objectContaining({
        status: DocumentProcessingOutboxStatus.PENDING,
        lockedAt: null,
        lastError: 'Redis unavailable',
      }),
    });
    expect(logger.error).toHaveBeenCalled();
  });

  it('moves an event to dead letter after the dispatch retry budget', async () => {
    queue.add.mockRejectedValue(new Error('Redis unavailable'));

    await (dispatcher as unknown as DispatcherInternals).dispatch({
      id: 'event-3',
      attachmentId: 'attachment-3',
      userId: 'user-1',
      attempts: 12,
    });

    expect(prisma.documentProcessingOutboxEvent.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'event-3',
        status: DocumentProcessingOutboxStatus.PROCESSING,
      },
      data: expect.objectContaining({
        status: DocumentProcessingOutboxStatus.DEAD_LETTER,
      }),
    });
  });
});
