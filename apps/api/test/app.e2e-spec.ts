import { INestApplication, ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { VersioningType } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';

import { HealthModule } from '../src/modules/health/health.module';
import { HealthService } from '../src/modules/health/health.service';

describe('Health API (e2e)', () => {
  let app: INestApplication<App>;

  const healthService = {
    getLiveness: jest.fn(),
    getReadiness: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [HealthModule],
    })
      .overrideProvider(HealthService)
      .useValue(healthService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health/live returns a successful liveness response', async () => {
    healthService.getLiveness.mockReturnValue({
      status: 'ok',
      timestamp: '2026-01-01T00:00:00.000Z',
    });

    await request(app.getHttpServer())
      .get('/health/live')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual({
          status: 'ok',
          timestamp: '2026-01-01T00:00:00.000Z',
        });
      });
  });

  it('GET /health/ready returns dependency status when the service is ready', async () => {
    const readiness = {
      status: 'ok',
      checks: [
        { name: 'prisma', status: 'up' },
        { name: 'redis', status: 'up' },
        { name: 'opensearch', status: 'up' },
      ],
      timestamp: '2026-01-01T00:00:00.000Z',
    };
    healthService.getReadiness.mockResolvedValue(readiness);

    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual(readiness);
      });
  });

  it('GET /health/ready returns 503 when a dependency is unavailable', async () => {
    healthService.getReadiness.mockRejectedValue(
      new ServiceUnavailableException({
        status: 'degraded',
        checks: [{ name: 'redis', status: 'down' }],
      }),
    );

    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(503)
      .expect(({ body }) => {
        expect(body.statusCode).toBe(503);
      });
  });
});
