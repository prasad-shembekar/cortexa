import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ContentRepository } from './content.repository';
import { ContentType, Visibility } from '@prisma/client';

describe('ContentRepository folder ownership', () => {
  const transaction = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn().mockResolvedValue(1),
    workspaceActivity: { create: jest.fn() },
    searchOutboxEvent: { create: jest.fn() },
    workspace: {
      findFirst: jest.fn().mockResolvedValue({ id: 'workspace-a' }),
    },
    content: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    contentVersion: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    contentBlock: { findMany: jest.fn().mockResolvedValue([]) },
    attachment: { findMany: jest.fn().mockResolvedValue([]) },
    folder: {
      findFirst: jest.fn(),
    },
  };

  const prisma = {
    ...transaction,
    $transaction: jest.fn(
      async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        callback(transaction as unknown as Prisma.TransactionClient),
    ),
  };

  let repository: ContentRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new ContentRepository(prisma as unknown as PrismaService);
  });

  it('commits a search outbox event with a newly created content record', async () => {
    const content = { id: 'content-a', userId: 'user-a' };
    prisma.content.create.mockResolvedValue(content);

    await expect(
      repository.create('content-a', 'user-a', {
        title: 'Private note',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
      }),
    ).resolves.toBe(content);

    expect(transaction.content.create).toHaveBeenCalledTimes(1);
    const createCalls = transaction.content.create.mock
      .calls as unknown as Array<[{ data: { workspaceId: string } }]>;
    expect(createCalls[0]?.[0].data.workspaceId).toBe('workspace-a');

    expect(prisma.searchOutboxEvent.create).toHaveBeenCalledWith({
      data: {
        entityType: 'CONTENT',
        entityId: 'content-a',
        userId: 'user-a',
        operation: 'UPSERT',
      },
    });
  });

  it('restores only a deleted content record owned by the caller and emits an upsert event', async () => {
    const deleted = {
      id: 'content-a',
      userId: 'user-a',
      deletedAt: new Date(),
    };
    const restored = { ...deleted, deletedAt: null };
    transaction.content.findFirst.mockResolvedValue(deleted);
    transaction.content.update.mockResolvedValue(restored);

    await expect(
      repository.restoreDeleted('user-a', 'content-a'),
    ).resolves.toBe(restored);

    expect(transaction.content.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'content-a',
        userId: 'user-a',
        workspace: { ownerUserId: 'user-a', slug: 'personal' },
        deletedAt: { not: null },
      },
    });
    expect(transaction.content.update).toHaveBeenCalledWith({
      where: { id: 'content-a' },
      data: { deletedAt: null },
    });
    expect(prisma.searchOutboxEvent.create).toHaveBeenCalledWith({
      data: {
        entityType: 'CONTENT',
        entityId: 'content-a',
        userId: 'user-a',
        operation: 'UPSERT',
      },
    });
  });

  it('rejects creating content inside a folder owned by another user', async () => {
    prisma.folder.findFirst.mockResolvedValue(null);

    await expect(
      repository.create('content-a', 'user-a', {
        title: 'Private note',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
        folderId: 'folder-b',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.folder.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'folder-b',
        userId: 'user-a',
        workspace: { ownerUserId: 'user-a', slug: 'personal' },
        workspaceId: 'workspace-a',
        deletedAt: null,
      },
      select: { id: true },
    });
    expect(prisma.content.create).not.toHaveBeenCalled();
  });

  it('rejects moving content into a folder owned by another user', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-a',
      userId: 'user-a',
    });
    prisma.folder.findFirst.mockResolvedValue(null);

    await expect(
      repository.move('user-a', 'content-a', 'folder-b'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.content.update).not.toHaveBeenCalled();
  });

  it('captures the previous content state before updating it', async () => {
    transaction.content.findFirst.mockResolvedValue({
      id: 'content-a',
      userId: 'user-a',
      title: 'Before',
      description: 'Original description',
      type: ContentType.NOTE,
      visibility: Visibility.PRIVATE,
      folderId: null,
      favorite: false,
      archivedAt: null,
      deletedAt: null,
    });
    transaction.content.update.mockResolvedValue({
      id: 'content-a',
      userId: 'user-a',
      title: 'After',
    });

    await repository.update('user-a', 'content-a', { title: 'After' });

    const versionCalls = transaction.contentVersion.create.mock
      .calls as unknown as Array<
      [
        {
          data: {
            contentId: string;
            versionNumber: number;
            createdById: string;
            snapshot: { title: string; description: string };
          };
        },
      ]
    >;
    expect(versionCalls[0]?.[0].data).toMatchObject({
      contentId: 'content-a',
      versionNumber: 1,
      createdById: 'user-a',
      snapshot: {
        title: 'Before',
        description: 'Original description',
      },
    });
  });

  it('rejects updating content to reference a deleted or foreign folder', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-a',
      userId: 'user-a',
    });
    prisma.folder.findFirst.mockResolvedValue(null);

    await expect(
      repository.update('user-a', 'content-a', {
        folderId: 'folder-b',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.content.update).not.toHaveBeenCalled();
  });
});
