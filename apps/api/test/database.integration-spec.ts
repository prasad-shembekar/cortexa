import { NotFoundException } from '@nestjs/common';
import { ContentType, Visibility } from '@prisma/client';

import { LoggerService } from '../src/common/logger/logger.service';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { ContentRepository } from '../src/modules/content/content.repository';
import { FolderRepository } from '../src/modules/folder/folder.repository';

describe('PostgreSQL repository integration (migrations applied)', () => {
  let prisma: PrismaService;
  let contentRepository: ContentRepository;
  let folderRepository: FolderRepository;

  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as LoggerService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'DATABASE_URL is required for PostgreSQL integration tests',
      );
    }

    prisma = new PrismaService(logger);
    await prisma.$connect();
    contentRepository = new ContentRepository(prisma);
    folderRepository = new FolderRepository(prisma);
  });

  beforeEach(async () => {
    await prisma.contentTag.deleteMany();
    await prisma.contentBlock.deleteMany();
    await prisma.attachment.deleteMany();
    await prisma.content.deleteMany();
    await prisma.folder.deleteMany();
    await prisma.tag.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();

    await prisma.user.createMany({
      data: [
        {
          id: 'integration-user-a',
          email: 'integration-a@example.test',
          passwordHash: 'test-hash',
          displayName: 'Integration A',
        },
        {
          id: 'integration-user-b',
          email: 'integration-b@example.test',
          passwordHash: 'test-hash',
          displayName: 'Integration B',
        },
      ],
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('prevents one user from reading another user content', async () => {
    await prisma.content.create({
      data: {
        id: 'integration-content-a',
        userId: 'integration-user-a',
        title: 'Private content',
      },
    });

    await expect(
      contentRepository.findById('integration-user-b', 'integration-content-a'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('prevents one user from moving another user content', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-b',
        userId: 'integration-user-b',
        name: 'B folder',
      },
    });
    await prisma.content.create({
      data: {
        id: 'integration-content-a',
        userId: 'integration-user-a',
        title: 'Private content',
      },
    });

    await expect(
      contentRepository.move(
        'integration-user-b',
        'integration-content-a',
        'integration-folder-b',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const unchanged = await prisma.content.findUniqueOrThrow({
      where: { id: 'integration-content-a' },
    });
    expect(unchanged.userId).toBe('integration-user-a');
    expect(unchanged.folderId).toBeNull();
  });

  it('prevents creating content in another user folder', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-a',
        userId: 'integration-user-a',
        name: 'A folder',
      },
    });

    await expect(
      contentRepository.create('integration-content-b', 'integration-user-b', {
        title: 'Cross-tenant content',
        type: ContentType.NOTE,
        visibility: Visibility.PRIVATE,
        folderId: 'integration-folder-a',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      prisma.content.findUnique({
        where: { id: 'integration-content-b' },
      }),
    ).resolves.toBeNull();
  });

  it('prevents creating a folder under another user folder', async () => {
    await prisma.folder.create({
      data: {
        id: 'integration-folder-a',
        userId: 'integration-user-a',
        name: 'A folder',
      },
    });

    await expect(
      folderRepository.create('integration-user-b', 'integration-folder-b', {
        name: 'Child folder',
        parentFolderId: 'integration-folder-a',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      prisma.folder.findUnique({
        where: { id: 'integration-folder-b' },
      }),
    ).resolves.toBeNull();
  });

  it('enforces unique user email at the database boundary', async () => {
    await expect(
      prisma.user.create({
        data: {
          id: 'integration-user-duplicate',
          email: 'integration-a@example.test',
          passwordHash: 'test-hash',
          displayName: 'Duplicate',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
