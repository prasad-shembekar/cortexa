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
  const client = {
    search: jest.fn(),
  };
  const openSearchService = {
    getClient: jest.fn(() => client),
  };

  let repository: SearchRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    client.search.mockResolvedValue({
      body: {
        hits: {
          total: { value: 0 },
          hits: [],
        },
      },
    });
    repository = new SearchRepository(
      openSearchService as unknown as OpenSearchService,
    );
  });

  it('always filters search results to the authenticated user', async () => {
    await repository.search('user-a', 'meeting notes', 1, 10);

    const call = client.search.mock.calls.at(0);
    if (!call) throw new Error('Expected OpenSearch search call');
    const request = call[0] as unknown as SearchRequest;

    expect(request.body.query.bool.filter).toContainEqual({
      term: { userId: 'user-a' },
    });
  });

  it('escapes wildcard operators supplied in the search phrase', async () => {
    await repository.search('user-a', 'report*?', 1, 10);

    const request = client.search.mock.calls[0][0];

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
