import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';
import { SearchOutboxStatus } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class MetricsService implements OnModuleInit {
  readonly registry: Registry;
  readonly httpRequestsTotal: Histogram;
  readonly httpRequestDurationSeconds: Histogram;
  readonly searchOutboxEvents: Gauge;
  readonly searchOutboxOldestPendingAgeSeconds: Gauge;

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
  }

  onModuleInit(): void {
    this.registry.setDefaultLabels({
      service: 'information-os-api',
    });
  }

  async getMetrics(): Promise<string> {
    await this.refreshSearchOutboxMetrics();
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  private async refreshSearchOutboxMetrics(): Promise<void> {
    const grouped = await this.prisma.searchOutboxEvent.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    this.searchOutboxEvents.reset();

    for (const group of grouped) {
      this.searchOutboxEvents.set(
        { status: group.status },
        group._count._all,
      );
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
