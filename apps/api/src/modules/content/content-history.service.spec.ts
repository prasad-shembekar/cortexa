import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ContentRepository } from './content.repository';
import { ContentHistoryService } from './content-history.service';

describe('ContentHistoryService authorization', () => {
  const prisma = {
    content: { findFirst: jest.fn() },
    contentComment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
    contentVersion: { findMany: jest.fn(), findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const contentRepository = {
    update: jest.fn(),
  };

  let service: ContentHistoryService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
    );
    service = new ContentHistoryService(
      prisma as unknown as PrismaService,
      contentRepository as unknown as ContentRepository,
    );
  });

  it('does not expose comments when the caller does not own the content', async () => {
    prisma.content.findFirst.mockResolvedValue(null);

    await expect(service.listComments('user-a', 'content-b')).rejects.toThrow(
      NotFoundException,
    );

    expect(prisma.contentComment.findMany).not.toHaveBeenCalled();
  });

  it('does not expose version history when the caller does not own the content', async () => {
    prisma.content.findFirst.mockResolvedValue(null);

    await expect(service.listVersions('user-a', 'content-b')).rejects.toThrow(
      NotFoundException,
    );

    expect(prisma.contentVersion.findMany).not.toHaveBeenCalled();
  });

  it('limits comment edits to the comment author and owned content', async () => {
    prisma.content.findFirst.mockResolvedValue({ id: 'content-a' });
    prisma.contentComment.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.updateComment('user-a', 'content-a', 'comment-b', {
        body: 'Changed',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.contentComment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'comment-b',
          contentId: 'content-a',
          authorId: 'user-a',
          deletedAt: null,
          content: {
            userId: 'user-a',
            workspace: { ownerUserId: 'user-a', slug: 'personal' },
            deletedAt: null,
          },
        },
      }),
    );
  });
});
