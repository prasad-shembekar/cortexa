import { SearchOutboxStatus } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { MetricsService } from './metrics.service';

describe('MetricsService search outbox metrics', () => {
  const prisma = {
    $transaction: jest.fn(),
    searchOutboxEvent: {
      groupBy: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  let service: MetricsService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockResolvedValue({ queues: [], costs: [] });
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
      'search_outbox_oldest_pending_age_seconds{service="cortexa-api"} 0',
    );
  });

  it('exports bounded queue and cost labels and reports a collection failure', async () => {
    prisma.searchOutboxEvent.groupBy.mockResolvedValue([]);
    prisma.searchOutboxEvent.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockResolvedValueOnce({
      queues: [{ queue: 'documents', ready: 3n, failed: 1n, oldest: null }],
      costs: [{ estimated: false, cost: 42n }],
    });
    const metrics = await service.getMetrics();
    expect(metrics).toContain(
      'cortexa_queue_ready{queue="documents",service="cortexa-api"} 3',
    );
    expect(metrics).toContain(
      'cortexa_ai_cost_24h_micro_usd{estimated="false",service="cortexa-api"} 42',
    );
    prisma.$transaction.mockRejectedValueOnce(new Error('fixture failure'));
    expect(await service.getMetrics()).toContain(
      'cortexa_operational_snapshot_up{service="cortexa-api"} 0',
    );
  });
});
