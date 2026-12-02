import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { TagRepository } from './tag.repository';

describe('TagRepository ownership', () => {
  const prisma = {
    tag: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    content: {
      findFirst: jest.fn(),
    },
    contentTag: {
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  let repository: TagRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new TagRepository(prisma as unknown as PrismaService);
  });

  it('scopes tag lookup to its owner', async () => {
    prisma.tag.findFirst.mockResolvedValue(null);

    await expect(repository.findByIdForUser('user-a', 'tag-b')).rejects.toThrow(
      NotFoundException,
    );

    expect(prisma.tag.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'tag-b',
        userId: 'user-a',
        workspace: { ownerUserId: 'user-a', slug: 'personal' },
      },
    });
  });

  it('does not assign another user tag to owned content', async () => {
    prisma.content.findFirst.mockResolvedValue({ id: 'content-a' });
    prisma.tag.findFirst.mockResolvedValue(null);

    await expect(
      repository.assignToContent('user-a', 'content-a', 'tag-b'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.contentTag.upsert).not.toHaveBeenCalled();
  });

  it('does not assign an owned tag to another user content', async () => {
    prisma.content.findFirst.mockResolvedValue(null);

    await expect(
      repository.assignToContent('user-a', 'content-b', 'tag-a'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.tag.findFirst).not.toHaveBeenCalled();
    expect(prisma.contentTag.upsert).not.toHaveBeenCalled();
  });

  it('rejects assigning a tag from a different workspace', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-a',
      workspaceId: 'workspace-a',
    });
    prisma.tag.findFirst.mockResolvedValue({
      id: 'tag-a',
      workspaceId: 'workspace-b',
    });

    await expect(
      repository.assignToContent('user-a', 'content-a', 'tag-a'),
    ).rejects.toThrow('Content and tag must belong to the same workspace');

    expect(prisma.contentTag.upsert).not.toHaveBeenCalled();
  });

  it('uses the composite key to make tag assignment idempotent', async () => {
    prisma.content.findFirst.mockResolvedValue({ id: 'content-a' });
    prisma.tag.findFirst.mockResolvedValue({ id: 'tag-a' });
    prisma.contentTag.upsert.mockResolvedValue({
      contentId: 'content-a',
      tagId: 'tag-a',
    });

    await repository.assignToContent('user-a', 'content-a', 'tag-a');

    expect(prisma.contentTag.upsert).toHaveBeenCalledWith({
      where: {
        contentId_tagId: {
          contentId: 'content-a',
          tagId: 'tag-a',
        },
      },
      update: {},
      create: {
        contentId: 'content-a',
        tagId: 'tag-a',
      },
    });
  });
});
