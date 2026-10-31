import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.module';
import { OpenSearchService } from '../../common/opensearch/opensearch.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly openSearch: OpenSearchService,
  ) {}

  getLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const checks = await Promise.allSettled([
      this.checkPrisma(),
      this.checkRedis(),
      this.checkOpenSearch(),
    ]);

    const statuses = checks.map((result, index) => {
      const names = ['prisma', 'redis', 'opensearch'];
      const error =
        result.status === 'rejected'
          ? (result.reason as Error)?.message
          : undefined;
      return {
        name: names[index],
        status: result.status === 'fulfilled' ? 'up' : 'down',
        error,
      };
    });

    const allUp = statuses.every((s) => s.status === 'up');

    if (!allUp) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        checks: statuses,
        timestamp: new Date().toISOString(),
      });
    }

    return {
      status: 'ok',
      checks: statuses,
      timestamp: new Date().toISOString(),
    };
  }

  private async checkPrisma(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }

  private async checkRedis(): Promise<void> {
    const result = await this.redis.ping();
    if (result !== 'PONG') {
      throw new Error('Redis ping failed');
    }
  }

  private async checkOpenSearch(): Promise<void> {
    const isUp = await this.openSearch.ping();
    if (!isUp) {
      throw new Error('OpenSearch ping failed');
    }
  }
}
