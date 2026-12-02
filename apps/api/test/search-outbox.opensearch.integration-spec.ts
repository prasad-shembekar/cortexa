import { execFileSync } from 'node:child_process';

import { ConfigService } from '@nestjs/config';
import {
  SearchOutboxEntityType,
  SearchOutboxOperation,
  SearchOutboxStatus,
} from '@prisma/client';

import { LoggerService } from '../src/common/logger/logger.service';
import { OpenSearchService } from '../src/common/opensearch/opensearch.service';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { SearchOutboxWorker } from '../src/modules/search-outbox/search-outbox.worker';
import { SearchIndexService } from '../src/modules/search/search-index.service';

describe('Search outbox OpenSearch outage/recovery integration', () => {
  jest.setTimeout(120_000);
  let prisma: PrismaService;
  let openSearch: OpenSearchService;
  let searchIndex: SearchIndexService;
  let worker: SearchOutboxWorker;
  let containerId: string;

  const logger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as LoggerService;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL || !process.env.OPENSEARCH_NODE) {
      throw new Error('DATABASE_URL and OPENSEARCH_NODE are required');
    }

    containerId = execFileSync(
      'docker',
      [
        'ps',
        '--filter',
        'ancestor=opensearchproject/opensearch:3',
        '--format',
        '{{.ID}}',
      ],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')[0];

    if (!containerId) {
      throw new Error(
        'The OpenSearch integration service container was not found',
      );
    }

    prisma = new PrismaService(logger);
    await prisma.$connect();
    openSearch = new OpenSearchService(
      new ConfigService({ OPENSEARCH_NODE: process.env.OPENSEARCH_NODE }),
    );
    searchIndex = new SearchIndexService(openSearch, prisma, logger);
    worker = new SearchOutboxWorker(prisma, searchIndex, logger);
    await searchIndex.createIndexIfNotExists();
  });

  afterAll(async () => {
    if (containerId) {
      try {
        execFileSync('docker', ['start', containerId], { stdio: 'ignore' });
      } catch {
        // Preserve the original test failure; CI will tear down the service.
      }
    }
    await openSearch?.onModuleDestroy();
    await prisma?.$disconnect();
  });

  it('retains a committed event during an OpenSearch outage and delivers it after recovery', async () => {
    const suffix = Date.now().toString();
    const userId = `outage-user-${suffix}`;
    const contentId = `outage-content-${suffix}`;
    const eventId = `outage-event-${suffix}`;

    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@example.test`,
        passwordHash: 'integration-test-hash',
        displayName: 'Outage Integration',
      },
    });
    await prisma.workspace.create({
      data: {
        id: `personal-${userId}`,
        ownerUserId: userId,
        name: 'Personal',
        slug: 'personal',
        isDefault: true,
      },
    });
    await prisma.content.create({
      data: {
        id: contentId,
        userId,
        workspaceId: `personal-${userId}`,
        title: 'Committed while search is unavailable',
      },
    });
    await prisma.searchOutboxEvent.create({
      data: {
        id: eventId,
        entityType: SearchOutboxEntityType.CONTENT,
        entityId: contentId,
        userId,
        operation: SearchOutboxOperation.UPSERT,
      },
    });

    const event = {
      id: eventId,
      entityType: SearchOutboxEntityType.CONTENT,
      entityId: contentId,
      userId,
      operation: SearchOutboxOperation.UPSERT,
      attempts: 1,
    };

    try {
      execFileSync('docker', ['stop', containerId], { stdio: 'ignore' });
      await worker['processEvent'](event);

      const pending = await prisma.searchOutboxEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(pending.status).toBe(SearchOutboxStatus.PENDING);
      expect(pending.lastError).toBeTruthy();

      execFileSync('docker', ['start', containerId], { stdio: 'ignore' });
      let recovered = false;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        if (await openSearch.ping()) {
          recovered = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 2_000));
      }
      expect(recovered).toBe(true);

      await worker['processEvent']({ ...event, attempts: 2 });

      const processed = await prisma.searchOutboxEvent.findUniqueOrThrow({
        where: { id: eventId },
      });
      expect(processed.status).toBe(SearchOutboxStatus.PROCESSED);

      const indexed = await openSearch.getClient().get({
        index: searchIndex.getIndexName(),
        id: `CONTENT:${contentId}`,
      });
      expect(indexed.body._source).toMatchObject({
        entityId: contentId,
        userId,
        title: 'Committed while search is unavailable',
      });
    } finally {
      execFileSync('docker', ['start', containerId], { stdio: 'ignore' });
    }
  });
});
