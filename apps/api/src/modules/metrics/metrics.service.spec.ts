import { SearchOutboxStatus } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { MetricsService } from './metrics.service';

describe('MetricsService search outbox metrics', () => {
  const prisma = {
    searchOutboxEvent: {
      groupBy: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  let service: MetricsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MetricsService(prisma as unknown as PrismaService);
    service.onModuleInit();
  });

  it('exports outbox status counts and oldest pending age', async () => {
    prisma.searchOutboxEvent.groupBy.mockResolvedValue([
      { status: SearchOutboxStatus.PENDING, _count: { _all: 3 } },
      { status: SearchOutboxStatus.DEAD_LETTER, _count: { _all: 1 } },
    ]);
    prisma.searchOutboxEvent.findFirst.mockResolvedValue({
      createdAt: new Date(Date.now() - 30_000),
    });

    const metrics = await service.getMetrics();

    expect(prisma.searchOutboxEvent.groupBy).toHaveBeenCalledWith({
      by: ['status'],
      _count: { _all: true },
    });
    expect(metrics).toContain('search_outbox_events');
    expect(metrics).toContain('status="PENDING"');
    expect(metrics).toContain('status="DEAD_LETTER"');
    expect(metrics).toContain('search_outbox_oldest_pending_age_seconds');
  });

  it('reports zero pending age when the queue is empty', async () => {
    prisma.searchOutboxEvent.groupBy.mockResolvedValue([]);
    prisma.searchOutboxEvent.findFirst.mockResolvedValue(null);

    const metrics = await service.getMetrics();

    expect(metrics).toMatch(
      /search_outbox_oldest_pending_age_seconds(?:\\{[^}]*\\})? 0/,
    );
  });
});
