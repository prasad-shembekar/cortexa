import { Test, TestingModule } from '@nestjs/testing';

import { SearchService } from './search.service';
import { SearchRepository } from './search.repository';

describe('SearchService', () => {
  let service: SearchService;

  const searchRepository = {
    search: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        {
          provide: SearchRepository,
          useValue: searchRepository,
        },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('search', () => {
    it('should pass search parameters to repository', async () => {
      const userId = 'user-1';

      const query = {
        q: 'resume',
        page: 1,
        limit: 10,
        type: 'ATTACHMENT',
      } as any;

      const response = {
        data: [
          {
            entityType: 'ATTACHMENT',
            entityId: 'attachment-1',
            userId,
            originalFileName: 'resume.pdf',
            score: 1,
          },
        ],
        meta: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      };

      searchRepository.search.mockResolvedValue(response);

      const result = await service.search(userId, query);

      expect(searchRepository.search).toHaveBeenCalledWith(
        userId,
        query.q,
        query.page,
        query.limit,
        query.type,
      );

      expect(result).toEqual(response);
    });

    it('should support search without entity type', async () => {
      const userId = 'user-1';

      const query = {
        q: 'auth',
        page: 2,
        limit: 2,
      } as any;

      const response = {
        data: [],
        meta: {
          page: 2,
          limit: 2,
          total: 0,
          totalPages: 0,
        },
      };

      searchRepository.search.mockResolvedValue(response);

      const result = await service.search(userId, query);

      expect(searchRepository.search).toHaveBeenCalledWith(
        userId,
        'auth',
        2,
        2,
        undefined,
      );

      expect(result).toEqual(response);
    });
  });
});
