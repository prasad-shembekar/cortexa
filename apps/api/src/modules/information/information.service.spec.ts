import {
  describe,
  beforeEach,
  afterEach,
  expect,
  it,
  jest,
} from '@jest/globals';

import { Test, TestingModule } from '@nestjs/testing';
import { InformationStatus, InformationType } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';

import { InformationService } from './information.service';
import { PrismaService } from '../../database/prisma/prisma.service';

const mockPrismaService = {
  information: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
};

describe('InformationService', () => {
  let service: InformationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InformationService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<InformationService>(InformationService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create information', async () => {
      const dto = {
        title: 'Prisma Notes',
        description: 'Learning Information OS',
        content: 'Today I learned Prisma.',
        type: InformationType.NOTE,
      };

      const information = {
        id: '1',
        ...dto,
        status: InformationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.information.create.mockResolvedValue(information);

      const result = await service.create(dto);

      expect(mockPrismaService.information.create).toHaveBeenCalledWith({
        data: dto,
      });

      expect(result).toEqual(information);
    });
  });

  describe('findAll', () => {
    it('should return paginated information', async () => {
      const information = [
        {
          id: '1',
          title: 'Prisma',
          description: 'Learning',
          content: 'NestJS',
          type: InformationType.NOTE,
          status: InformationStatus.ACTIVE,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockPrismaService.information.findMany.mockResolvedValue(information);
      mockPrismaService.information.count.mockResolvedValue(1);

      const query = {
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        order: 'desc',
      };

      const result = await service.findAll(query as any);

      expect(mockPrismaService.information.findMany).toHaveBeenCalled();

      expect(mockPrismaService.information.count).toHaveBeenCalled();

      expect(result.meta.total).toBe(1);

      expect(result.data).toEqual(information);
    });
  });

  describe('findOne', () => {
    it('should return information by id', async () => {
      const information = {
        id: '1',
        title: 'Prisma',
        description: 'Learning',
        content: 'NestJS',
        type: InformationType.NOTE,
        status: InformationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.information.findUnique.mockResolvedValue(information);

      const result = await service.findOne('1');

      expect(mockPrismaService.information.findUnique).toHaveBeenCalledWith({
        where: {
          id: '1',
        },
      });

      expect(result).toEqual(information);
    });

    it('should throw NotFoundException if information does not exist', async () => {
      mockPrismaService.information.findUnique.mockResolvedValue(null);

      await expect(service.findOne('100')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update information', async () => {
      const dto = {
        title: 'Updated Title',
      };

      const updated = {
        id: '1',
        title: 'Updated Title',
      };

      jest.spyOn(service, 'findOne').mockResolvedValue({} as any);

      mockPrismaService.information.update.mockResolvedValue(updated);

      const result = await service.update('1', dto);

      expect(mockPrismaService.information.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: dto,
      });

      expect(result).toEqual(updated);
    });
  });

  describe('remove', () => {
    it('should delete information', async () => {
      const deleted = {
        id: '1',
      };

      jest.spyOn(service, 'findOne').mockResolvedValue({} as any);

      mockPrismaService.information.delete.mockResolvedValue(deleted);

      const result = await service.remove('1');

      expect(mockPrismaService.information.delete).toHaveBeenCalledWith({
        where: {
          id: '1',
        },
      });

      expect(result).toEqual(deleted);
    });
  });
});
