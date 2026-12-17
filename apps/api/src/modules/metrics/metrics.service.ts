import { Injectable, OnModuleInit } from '@nestjs/common';
import { Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { SearchOutboxStatus } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class MetricsService implements OnModuleInit {
  readonly registry: Registry;
  readonly httpRequestsTotal: Histogram;
  readonly httpRequestDurationSeconds: Histogram;
  readonly searchOutboxEvents: Gauge;
  readonly searchOutboxOldestPendingAgeSeconds: Gauge;
  private readonly queueReady: Gauge<'queue'>;
  private readonly queueFailed: Gauge<'queue'>;
  private readonly queueLag: Gauge<'queue'>;
  private readonly aiDailyCost: Gauge<'estimated'>;
  private readonly snapshotUp: Gauge;

  constructor(private readonly prisma: PrismaService) {
    this.registry = new Registry();
    collectDefaultMetrics({ register: this.registry });

    this.httpRequestsTotal = new Histogram({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'path', 'status'],
      registers: [this.registry],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'path', 'status'],
      buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
      registers: [this.registry],
    });

    this.searchOutboxEvents = new Gauge({
      name: 'search_outbox_events',
      help: 'Current search outbox event count by delivery status',
      labelNames: ['status'],
      registers: [this.registry],
    });

    this.searchOutboxOldestPendingAgeSeconds = new Gauge({
      name: 'search_outbox_oldest_pending_age_seconds',
      help: 'Age in seconds of the oldest pending search outbox event',
      registers: [this.registry],
    });
    this.queueReady = new Gauge({
      name: 'cortexa_queue_ready',
      help: 'Eligible work waiting for a worker',
      labelNames: ['queue'],
      registers: [this.registry],
    });
    this.queueFailed = new Gauge({
      name: 'cortexa_queue_failed',
      help: 'Retained terminal failures',
      labelNames: ['queue'],
      registers: [this.registry],
    });
    this.queueLag = new Gauge({
      name: 'cortexa_queue_oldest_ready_seconds',
      help: 'Time since the oldest waiting job became eligible',
      labelNames: ['queue'],
      registers: [this.registry],
    });
    this.aiDailyCost = new Gauge({
      name: 'cortexa_ai_cost_24h_micro_usd',
      help: 'Recorded AI cost in micro USD over the last 24 hours',
      labelNames: ['estimated'],
      registers: [this.registry],
    });
    this.snapshotUp = new Gauge({
      name: 'cortexa_operational_snapshot_up',
      help: 'Whether database-backed operational metrics refreshed successfully',
      registers: [this.registry],
    });
  }

  onModuleInit(): void {
    this.registry.setDefaultLabels({
      service: 'cortexa-api',
    });
  }

  async getMetrics(): Promise<string> {
    try {
      await Promise.all([
        this.refreshSearchOutboxMetrics(),
        this.refreshOperationalMetrics(),
      ]);
      this.snapshotUp.set(1);
    } catch {
      this.snapshotUp.set(0);
    }
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  private async refreshOperationalMetrics() {
    const { queues, costs } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL statement_timeout = '2s'`;
      const queues = await tx.$queryRaw<
        { queue: string; ready: bigint; failed: bigint; oldest: Date | null }[]
      >`
        SELECT 'search' queue, COUNT(*) FILTER (WHERE "status" = 'PENDING') ready,
          COUNT(*) FILTER (WHERE "status" = 'DEAD_LETTER') failed,
          MIN("availableAt") FILTER (WHERE "status" = 'PENDING') oldest
        FROM "SearchOutboxEvent" WHERE "status" IN ('PENDING', 'DEAD_LETTER') AND "availableAt" <= NOW()
        UNION ALL
        SELECT 'documents', COUNT(*) FILTER (WHERE "status" = 'PENDING'),
          COUNT(*) FILTER (WHERE "status" = 'DEAD_LETTER'),
          MIN("availableAt") FILTER (WHERE "status" = 'PENDING')
        FROM "DocumentProcessingOutboxEvent" WHERE "status" IN ('PENDING', 'DEAD_LETTER') AND "availableAt" <= NOW()
        UNION ALL
        SELECT 'embeddings', COUNT(*) FILTER (WHERE "status" = 'PENDING'),
          COUNT(*) FILTER (WHERE "status" = 'DEAD_LETTER'),
          MIN("availableAt") FILTER (WHERE "status" = 'PENDING')
        FROM "EmbeddingOutboxEvent" WHERE "status" IN ('PENDING', 'DEAD_LETTER') AND "availableAt" <= NOW()
        UNION ALL
        SELECT 'object_deletion', COUNT(*), 0, MIN("availableAt")
        FROM "ManagedObjectDeletion" WHERE "availableAt" <= NOW()
        UNION ALL
        SELECT 'account_erasure', COUNT(*), 0, MIN("availableAt")
        FROM "AccountErasure" WHERE "availableAt" <= NOW()
        UNION ALL
        SELECT 'organization_erasure', COUNT(*), 0, MIN("availableAt")
        FROM "OrganizationErasure" WHERE "availableAt" <= NOW()
        UNION ALL
        SELECT 'billing', COUNT(*) FILTER (WHERE "failedAt" IS NULL),
          COUNT(*) FILTER (WHERE "failedAt" IS NOT NULL),
          MIN("availableAt") FILTER (WHERE "failedAt" IS NULL)
        FROM "BillingWebhookEvent" WHERE "completedAt" IS NULL AND "availableAt" <= NOW()
      `;
      const costs = await tx.$queryRaw<{ estimated: boolean; cost: bigint }[]>`
        SELECT "estimated", SUM("costMicroUsd")::BIGINT AS cost FROM "AiUsageEvent"
        WHERE "createdAt" > NOW() - INTERVAL '24 hours' GROUP BY "estimated"
      `;
      return { queues, costs };
    });
    for (const { queue, ready, failed, oldest } of queues) {
      this.queueReady.set({ queue }, Number(ready));
      this.queueFailed.set({ queue }, Number(failed));
      this.queueLag.set(
        { queue },
        oldest ? Math.max(0, (Date.now() - oldest.getTime()) / 1_000) : 0,
      );
    }
    this.aiDailyCost.set({ estimated: 'true' }, 0);
    this.aiDailyCost.set({ estimated: 'false' }, 0);
    for (const { estimated, cost } of costs)
      this.aiDailyCost.set({ estimated: String(estimated) }, Number(cost));
  }

  private async refreshSearchOutboxMetrics(): Promise<void> {
    const grouped = await this.prisma.searchOutboxEvent.groupBy({
      by: ['status'],
      _count: { id: true },
    });

    this.searchOutboxEvents.reset();

    for (const group of grouped) {
      this.searchOutboxEvents.set({ status: group.status }, group._count.id);
    }

    const oldestPending = await this.prisma.searchOutboxEvent.findFirst({
      where: { status: SearchOutboxStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });

    const ageSeconds = oldestPending
      ? Math.max(0, (Date.now() - oldestPending.createdAt.getTime()) / 1_000)
      : 0;

    this.searchOutboxOldestPendingAgeSeconds.set(ageSeconds);
  }
}
