import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';

import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;

  const healthService = {
    getLiveness: jest.fn(),
    getReadiness: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: healthService,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getLiveness', () => {
    it('should return liveness status', () => {
      const liveness = {
        status: 'ok',
        timestamp: new Date().toISOString(),
      };

      healthService.getLiveness.mockReturnValue(liveness);

      const result = controller.getLiveness();

      expect(healthService.getLiveness).toHaveBeenCalled();
      expect(result).toEqual(liveness);
    });
  });

  describe('getReadiness', () => {
    it('should return readiness status when all checks pass', async () => {
      const readiness = {
        status: 'ok',
        checks: [
          { name: 'prisma', status: 'up' },
          { name: 'redis', status: 'up' },
          { name: 'opensearch', status: 'up' },
        ],
        timestamp: new Date().toISOString(),
      };

      healthService.getReadiness.mockResolvedValue(readiness);

      const result = await controller.getReadiness();

      expect(healthService.getReadiness).toHaveBeenCalled();
      expect(result).toEqual(readiness);
    });

    it('should throw ServiceUnavailableException when readiness check fails', async () => {
      healthService.getReadiness.mockRejectedValue(
        new ServiceUnavailableException({
          status: 'degraded',
          checks: [
            { name: 'prisma', status: 'up' },
            { name: 'redis', status: 'down', error: 'Connection refused' },
            { name: 'opensearch', status: 'up' },
          ],
        }),
      );

      await expect(controller.getReadiness()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
