import {
  SearchOutboxEntityType,
  SearchOutboxOperation,
  SearchOutboxStatus,
} from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SearchIndexService } from '../search/search-index.service';
import { SearchOutboxWorker } from './search-outbox.worker';

interface OutboxUpdateArgs {
  where: { id: string };
  data: {
    status: SearchOutboxStatus;
    processedAt?: Date;
    availableAt?: Date;
    lockedAt: null;
    lastError: string | null;
  };
}

describe('SearchOutboxWorker', () => {
  const updateOutboxEvent = jest.fn<void, [OutboxUpdateArgs]>();
  const prisma = {
    searchOutboxEvent: {
      update: updateOutboxEvent,
    },
    content: {
      findFirst: jest.fn(),
    },
    folder: {
      findFirst: jest.fn(),
    },
    attachment: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  const searchIndex = {
    indexContent: jest.fn(),
    deleteContent: jest.fn(),
    indexFolder: jest.fn(),
    deleteFolder: jest.fn(),
    indexAttachment: jest.fn(),
    deleteAttachment: jest.fn(),
  };

  const logger = {
    error: jest.fn(),
  };

  let worker: SearchOutboxWorker;

  const event = {
    id: 'outbox-event-1',
    entityType: SearchOutboxEntityType.CONTENT,
    entityId: 'content-1',
    userId: 'user-1',
    operation: SearchOutboxOperation.UPSERT,
    attempts: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    worker = new SearchOutboxWorker(
      prisma as unknown as PrismaService,
      searchIndex as unknown as SearchIndexService,
      logger as unknown as LoggerService,
    );
  });

  it('indexes the latest owned content and marks the event processed', async () => {
    const content = { id: 'content-1', userId: 'user-1' };
    prisma.content.findFirst.mockResolvedValue(content);

    await worker['processEvent'](event);

    expect(prisma.content.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'content-1',
        userId: 'user-1',
        deletedAt: null,
      },
    });
    expect(searchIndex.indexContent).toHaveBeenCalledWith(content);
    const update = updateOutboxEvent.mock.calls[0]?.[0];
    expect(update?.where).toEqual({ id: event.id });
    expect(update?.data).toMatchObject({
      status: SearchOutboxStatus.PROCESSED,
      lockedAt: null,
      lastError: null,
    });
  });

  it('reconciles attachment documents when content is re-indexed', async () => {
    const content = { id: event.entityId, userId: event.userId };
    const attachment = { id: 'attachment-1', contentId: event.entityId };
    prisma.content.findFirst.mockResolvedValue(content);
    prisma.attachment.findMany.mockResolvedValue([attachment]);

    await worker['processEvent'](event);

    expect(searchIndex.indexContent).toHaveBeenCalledWith(content);
    expect(prisma.attachment.findMany).toHaveBeenCalledWith({
      where: {
        contentId: event.entityId,
        content: { userId: event.userId, deletedAt: null },
      },
    });
    expect(searchIndex.indexAttachment).toHaveBeenCalledWith(attachment);
  });

  it('removes stale search documents when the aggregate no longer exists', async () => {
    prisma.content.findFirst.mockResolvedValue(null);

    await worker['processEvent'](event);

    expect(searchIndex.deleteContent).toHaveBeenCalledWith(event.entityId);
    expect(searchIndex.indexContent).not.toHaveBeenCalled();
  });

  it('removes attachment documents when content is deleted', async () => {
    prisma.content.findFirst.mockResolvedValue(null);
    prisma.attachment.findMany.mockResolvedValue([{ id: 'attachment-1' }]);

    await worker['processEvent']({
      ...event,
      operation: SearchOutboxOperation.DELETE,
    });

    expect(prisma.attachment.findMany).toHaveBeenCalledWith({
      where: {
        contentId: event.entityId,
        content: { userId: event.userId },
      },
      select: { id: true },
    });
    expect(searchIndex.deleteAttachment).toHaveBeenCalledWith('attachment-1');
    expect(searchIndex.deleteContent).toHaveBeenCalledWith(event.entityId);
  });

  it('reconciles an older delete event against a restored aggregate', async () => {
    const restoredContent = { id: event.entityId, userId: event.userId };
    prisma.content.findFirst.mockResolvedValue(restoredContent);

    await worker['processEvent']({
      ...event,
      operation: SearchOutboxOperation.DELETE,
    });

    expect(searchIndex.indexContent).toHaveBeenCalledWith(restoredContent);
    expect(searchIndex.deleteContent).not.toHaveBeenCalled();
  });

  it('retries transient indexing failures with delayed availability', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: event.entityId,
      userId: event.userId,
    });
    searchIndex.indexContent.mockRejectedValue(
      new Error('OpenSearch unavailable'),
    );

    await worker['processEvent'](event);

    const update = updateOutboxEvent.mock.calls[0]?.[0];
    if (!update) {
      throw new Error('Expected the outbox event to be rescheduled');
    }
    expect(update.data.status).toBe(SearchOutboxStatus.PENDING);
    expect(update.data.lockedAt).toBeNull();
    expect(update.data.lastError).toBe('OpenSearch unavailable');
    expect(update.data.availableAt).toBeInstanceOf(Date);
    expect(logger.error).toHaveBeenCalled();
  });

  it('moves an event to the dead-letter state after the retry limit', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: event.entityId,
      userId: event.userId,
    });
    searchIndex.indexContent.mockRejectedValue(new Error('Permanent failure'));

    await worker['processEvent']({ ...event, attempts: 12 });

    const update = updateOutboxEvent.mock.calls[0]?.[0];
    expect(update?.where).toEqual({ id: event.id });
    expect(update?.data).toMatchObject({
      status: SearchOutboxStatus.DEAD_LETTER,
      lockedAt: null,
    });
    expect(logger.error).toHaveBeenCalledWith(
      'Search outbox event processing failed',
      expect.objectContaining({ terminal: true }),
    );
  });

  it('deletes the correct entity type for delete events', async () => {
    await worker['processEvent']({
      ...event,
      entityType: SearchOutboxEntityType.ATTACHMENT,
      operation: SearchOutboxOperation.DELETE,
    });

    expect(searchIndex.deleteAttachment).toHaveBeenCalledWith(event.entityId);
    expect(searchIndex.indexAttachment).not.toHaveBeenCalled();
  });
  it('waits for an in-flight poll before completing graceful shutdown', async () => {
    let finishPoll: (() => void) | undefined;
    const inFlight = new Promise<void>((resolve) => {
      finishPoll = resolve;
    });
    worker['activePoll'] = inFlight;

    let shutdownFinished = false;
    const shutdown = worker.onModuleDestroy().then(() => {
      shutdownFinished = true;
    });

    await Promise.resolve();
    expect(shutdownFinished).toBe(false);

    finishPoll?.();
    await shutdown;

    expect(shutdownFinished).toBe(true);
  });

});
