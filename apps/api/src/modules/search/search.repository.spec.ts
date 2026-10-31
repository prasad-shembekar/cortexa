import { OpenSearchService } from '../../common/opensearch/opensearch.service';
import { SearchRepository } from './search.repository';

interface SearchRequest {
  body: {
    query: {
      bool: {
        filter: unknown[];
        must: Array<{ bool: { should: unknown[] } }>;
      };
    };
  };
}

describe('SearchRepository tenant isolation', () => {
  const searchMock = jest.fn((request: SearchRequest) => {
    void request;

    return {
      body: {
        hits: {
          total: { value: 0 },
          hits: [],
        },
      },
    };
  });
  const client = {
    search: searchMock,
  };
  const openSearchService = {
    getClient: jest.fn(() => client),
  };

  let repository: SearchRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    searchMock.mockClear();
    repository = new SearchRepository(
      openSearchService as unknown as OpenSearchService,
    );
  });

  it('always filters search results to the authenticated user', async () => {
    await repository.search('user-a', 'meeting notes', 1, 10);

    const request = searchMock.mock.calls[0]?.[0];
    if (!request) throw new Error('Expected OpenSearch search call');

    expect(request.body.query.bool.filter).toContainEqual({
      term: { userId: 'user-a' },
    });
  });

  it('escapes wildcard operators supplied in the search phrase', async () => {
    await repository.search('user-a', 'report*?', 1, 10);

    const request = searchMock.mock.calls[0]?.[0];
    if (!request) throw new Error('Expected OpenSearch search call');

    expect(request.body.query.bool.must[0].bool.should).toContainEqual({
      wildcard: {
        originalFileName: {
          value: '*report\\*\\?*',
          case_insensitive: true,
        },
      },
    });
  });
});
