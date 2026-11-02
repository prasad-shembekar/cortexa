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
      { status: SearchOutboxStatus.PENDING, _count: { id: 3 } },
      { status: SearchOutboxStatus.DEAD_LETTER, _count: { id: 1 } },
    ]);
    prisma.searchOutboxEvent.findFirst.mockResolvedValue({
      createdAt: new Date(Date.now() - 30_000),
    });

    const metrics = await service.getMetrics();

    expect(prisma.searchOutboxEvent.groupBy).toHaveBeenCalledWith({
      by: ['status'],
      _count: { id: true },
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

    expect(metrics).toContain(
      'search_outbox_oldest_pending_age_seconds{service="information-os-api"} 0',
    );
  });
});
