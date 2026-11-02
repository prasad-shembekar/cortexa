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

interface UpdateArguments {
  where: {
    id: string;
    status: DocumentProcessingOutboxStatus;
  };
  data: Record<string, unknown>;
}

describe('DocumentProcessingOutboxDispatcher', () => {
  const updateMany = jest.fn();
  const queueAdd = jest.fn();
  const loggerError = jest.fn();
  const prisma = {
    documentProcessingOutboxEvent: { updateMany },
  };
  const queue = { add: queueAdd };
  const logger = {
    error: loggerError,
  } as unknown as LoggerService;

  let dispatcher: DocumentProcessingOutboxDispatcher;

  const lastUpdate = (): UpdateArguments => {
    const calls = updateMany.mock.calls as unknown as Array<
      [UpdateArguments]
    >;
    return calls.at(-1)?.[0] as UpdateArguments;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    dispatcher = new DocumentProcessingOutboxDispatcher(
      prisma as unknown as PrismaService,
      queue as never,
      logger,
    );
  });

  it('publishes an event to BullMQ with a deterministic job id', async () => {
    queueAdd.mockResolvedValue({ id: 'attachment-1-event-1' });
    const event = {
      id: 'event-1',
      attachmentId: 'attachment-1',
      userId: 'user-1',
      attempts: 1,
    };

    await (dispatcher as unknown as DispatcherInternals).dispatch(event);

    expect(queueAdd).toHaveBeenCalledWith(
      'extract-document',
      { attachmentId: 'attachment-1', userId: 'user-1' },
      expect.objectContaining({
        jobId: 'attachment-1-event-1',
        attempts: 5,
      }),
    );
    expect(lastUpdate().where).toEqual({
      id: 'event-1',
      status: DocumentProcessingOutboxStatus.PROCESSING,
    });
    expect(lastUpdate().data.status).toBe(
      DocumentProcessingOutboxStatus.DISPATCHED,
    );
    expect(lastUpdate().data.lockedAt).toBeNull();
  });

  it('schedules retry when Redis publication fails', async () => {
    queueAdd.mockRejectedValue(new Error('Redis unavailable'));

    await (dispatcher as unknown as DispatcherInternals).dispatch({
      id: 'event-2',
      attachmentId: 'attachment-2',
      userId: 'user-1',
      attempts: 2,
    });

    expect(lastUpdate().where).toEqual({
      id: 'event-2',
      status: DocumentProcessingOutboxStatus.PROCESSING,
    });
    expect(lastUpdate().data.status).toBe(
      DocumentProcessingOutboxStatus.PENDING,
    );
    expect(lastUpdate().data.lockedAt).toBeNull();
    expect(lastUpdate().data.lastError).toBe('Redis unavailable');
    expect(loggerError).toHaveBeenCalled();
  });

  it('moves an event to dead letter after the dispatch retry budget', async () => {
    queueAdd.mockRejectedValue(new Error('Redis unavailable'));

    await (dispatcher as unknown as DispatcherInternals).dispatch({
      id: 'event-3',
      attachmentId: 'attachment-3',
      userId: 'user-1',
      attempts: 12,
    });

    expect(lastUpdate().where).toEqual({
      id: 'event-3',
      status: DocumentProcessingOutboxStatus.PROCESSING,
    });
    expect(lastUpdate().data.status).toBe(
      DocumentProcessingOutboxStatus.DEAD_LETTER,
    );
  });
});
