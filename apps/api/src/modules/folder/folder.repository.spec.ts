import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { FolderRepository } from './folder.repository';

describe('FolderRepository ownership', () => {
  const transaction = {
    searchOutboxEvent: { create: jest.fn() },
    workspace: {
      findFirst: jest.fn().mockResolvedValue({ id: 'workspace-a' }),
    },
    folder: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
  };

  const prisma = {
    ...transaction,
    $transaction: jest.fn(
      async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        callback(transaction as unknown as Prisma.TransactionClient),
    ),
  };

  let repository: FolderRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new FolderRepository(prisma as unknown as PrismaService);
  });

  describe('findById', () => {
    it('scopes folder lookup to the authenticated owner', async () => {
      const folder = { id: 'folder-a', userId: 'user-a' };
      prisma.folder.findFirst.mockResolvedValue(folder);

      await expect(repository.findById('user-a', 'folder-a')).resolves.toBe(
        folder,
      );
      expect(prisma.folder.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'folder-a',
          userId: 'user-a',
          workspace: { ownerUserId: 'user-a', slug: 'personal' },
          deletedAt: null,
        },
      });
    });

    it('does not return a folder owned by another user', async () => {
      prisma.folder.findFirst.mockResolvedValue(null);

      await expect(repository.findById('user-a', 'folder-b')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.folder.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'folder-b',
          userId: 'user-a',
          workspace: { ownerUserId: 'user-a', slug: 'personal' },
          deletedAt: null,
        },
      });
    });
  });

  it('requires the parent folder to be restored before a deleted child folder', async () => {
    transaction.folder.findFirst
      .mockResolvedValueOnce({
        id: 'folder-child',
        userId: 'user-a',
        parentFolderId: 'folder-parent',
        deletedAt: new Date(),
      })
      .mockResolvedValueOnce(null);

    await expect(
      repository.restoreDeleted('user-a', 'folder-child'),
    ).rejects.toThrow('Restore the parent folder before restoring this folder');
    expect(transaction.folder.update).not.toHaveBeenCalled();
  });

  it('restores only a deleted folder owned by the caller and emits an upsert event', async () => {
    const deleted = { id: 'folder-a', userId: 'user-a', deletedAt: new Date() };
    const restored = { ...deleted, deletedAt: null };
    transaction.folder.findFirst.mockResolvedValue(deleted);
    transaction.folder.update.mockResolvedValue(restored);

    await expect(repository.restoreDeleted('user-a', 'folder-a')).resolves.toBe(
      restored,
    );

    expect(transaction.folder.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'folder-a',
        userId: 'user-a',
        workspace: { ownerUserId: 'user-a', slug: 'personal' },
        deletedAt: { not: null },
      },
    });
    expect(transaction.folder.update).toHaveBeenCalledWith({
      where: { id: 'folder-a' },
      data: { deletedAt: null },
    });
    expect(prisma.searchOutboxEvent.create).toHaveBeenCalledWith({
      data: {
        entityType: 'FOLDER',
        entityId: 'folder-a',
        userId: 'user-a',
        operation: 'UPSERT',
      },
    });
  });

  describe('create', () => {
    it('commits a search outbox event with a newly created folder', async () => {
      const folder = { id: 'folder-a', userId: 'user-a', name: 'Notes' };
      prisma.folder.create.mockResolvedValue(folder);

      await expect(
        repository.create('user-a', 'folder-a', { name: 'Notes' }),
      ).resolves.toBe(folder);

      expect(prisma.searchOutboxEvent.create).toHaveBeenCalledWith({
        data: {
          entityType: 'FOLDER',
          entityId: 'folder-a',
          userId: 'user-a',
          operation: 'UPSERT',
        },
      });
    });

    it('rejects a parent folder that is not owned by the caller', async () => {
      prisma.folder.findFirst.mockResolvedValue(null);

      await expect(
        repository.create('user-a', 'new-folder', {
          name: 'Child',
          parentFolderId: 'foreign-parent',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.folder.create).not.toHaveBeenCalled();
    });

    it('persists the authenticated owner after validating the parent', async () => {
      prisma.folder.findFirst.mockResolvedValue({
        id: 'parent-a',
        userId: 'user-a',
      });
      prisma.folder.create.mockResolvedValue({
        id: 'child-a',
        userId: 'user-a',
        workspaceId: 'workspace-a',
        parentFolderId: 'parent-a',
        name: 'Child',
      });

      await repository.create('user-a', 'child-a', {
        name: 'Child',
        parentFolderId: 'parent-a',
      });

      expect(prisma.folder.create).toHaveBeenCalledWith({
        data: {
          id: 'child-a',
          userId: 'user-a',
          workspaceId: 'workspace-a',
          parentFolderId: 'parent-a',
          name: 'Child',
          description: undefined,
          slug: undefined,
          icon: undefined,
          color: undefined,
        },
      });
    });
  });

  describe('update', () => {
    it('rejects moving a folder into one of its descendants', async () => {
      prisma.folder.findFirst
        .mockResolvedValueOnce({
          id: 'folder-a',
          userId: 'user-a',
          parentFolderId: null,
        })
        .mockResolvedValueOnce({
          id: 'folder-b',
          userId: 'user-a',
          parentFolderId: 'folder-a',
        });
      prisma.folder.findUnique.mockResolvedValue({
        parentFolderId: 'folder-a',
      });

      await expect(
        repository.update('user-a', 'folder-a', {
          parentFolderId: 'folder-b',
        }),
      ).rejects.toThrow(
        'A folder cannot be moved into itself or one of its descendants',
      );

      expect(prisma.folder.update).not.toHaveBeenCalled();
    });

    it('rejects moving a folder under a parent owned by another user', async () => {
      prisma.folder.findFirst
        .mockResolvedValueOnce({ id: 'folder-a', userId: 'user-a' })
        .mockResolvedValueOnce(null);

      await expect(
        repository.update('user-a', 'folder-a', {
          parentFolderId: 'foreign-parent',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.folder.update).not.toHaveBeenCalled();
    });
  });

  describe('hierarchy traversal', () => {
    it('rejects a move when the existing parent chain already contains a cycle', async () => {
      prisma.folder.findFirst
        .mockResolvedValueOnce({
          id: 'folder-target',
          userId: 'user-a',
          parentFolderId: null,
        })
        .mockResolvedValueOnce({
          id: 'parent-a',
          userId: 'user-a',
          parentFolderId: null,
        });
      prisma.folder.findUnique
        .mockResolvedValueOnce({ parentFolderId: 'parent-b' })
        .mockResolvedValueOnce({ parentFolderId: 'parent-a' });

      await expect(
        repository.update('user-a', 'folder-target', {
          parentFolderId: 'parent-a',
        }),
      ).rejects.toThrow('The existing folder hierarchy contains a cycle');

      expect(prisma.folder.update).not.toHaveBeenCalled();
    });

    it('rejects a move when a parent disappears during hierarchy traversal', async () => {
      prisma.folder.findFirst
        .mockResolvedValueOnce({
          id: 'folder-target',
          userId: 'user-a',
          parentFolderId: null,
        })
        .mockResolvedValueOnce({
          id: 'parent-a',
          userId: 'user-a',
          parentFolderId: null,
        });
      prisma.folder.findUnique.mockResolvedValue(null);

      await expect(
        repository.update('user-a', 'folder-target', {
          parentFolderId: 'parent-a',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.folder.update).not.toHaveBeenCalled();
    });
  });

  describe.each([
    [
      'favorite',
      (repo: FolderRepository) => repo.favorite('user-a', 'folder-b', true),
    ],
    [
      'archive',
      (repo: FolderRepository) => repo.archive('user-a', 'folder-b', true),
    ],
    ['remove', (repo: FolderRepository) => repo.remove('user-a', 'folder-b')],
  ])('%s ownership guard', (_operation, invoke) => {
    it('does not mutate a folder the caller does not own', async () => {
      prisma.folder.findFirst.mockResolvedValue(null);

      await expect(invoke(repository)).rejects.toThrow(NotFoundException);
      expect(prisma.folder.update).not.toHaveBeenCalled();
    });
  });
});
