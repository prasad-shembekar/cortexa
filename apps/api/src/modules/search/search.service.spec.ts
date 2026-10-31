import { Test, TestingModule } from '@nestjs/testing';

import { SearchDto, SearchEntityType } from './dto/search.dto';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';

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

      const query = new SearchDto();
      query.q = 'resume';
      query.page = 1;
      query.limit = 10;
      query.type = SearchEntityType.ATTACHMENT;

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

      const query = new SearchDto();
      query.q = 'auth';
      query.page = 2;
      query.limit = 2;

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
