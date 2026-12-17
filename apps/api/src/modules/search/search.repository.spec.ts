import { OpenSearchService } from '../../common/opensearch/opensearch.service';
import { workspaceContext } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { EmbeddingProvider } from './embedding-provider.interface';
import { SearchRepository } from './search.repository';

describe('SearchRepository tenant isolation and hybrid ranking', () => {
  const searchMock = jest.fn((request: { index: string; body: unknown }) => {
    void request;
    return { body: { hits: { total: { value: 0 }, hits: [] } } };
  });
  const client = { search: searchMock };
  const openSearchService = { getClient: jest.fn(() => client) };
  const prisma = { $queryRawUnsafe: jest.fn().mockResolvedValue([]) };
  const embedMock = jest.fn();
  const embeddingProvider: EmbeddingProvider = {
    providerName: 'test-provider',
    model: 'test-model',
    dimensions: 3,
    isConfigured: jest.fn(() => false),
    embed: embedMock,
  };

  let repository: SearchRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repository = new SearchRepository(
      openSearchService as unknown as OpenSearchService,
      prisma as unknown as PrismaService,
      embeddingProvider,
    );
  });

  it('always filters lexical search to the authenticated user', async () => {
    await repository.search('user-a', 'meeting notes', 1, 10);
    const request = searchMock.mock.calls[0]?.[0] as {
      body: { query: { bool: { filter: unknown[] } } };
    };
    expect(request.body.query.bool.filter).toContainEqual({
      term: { userId: 'user-a' },
    });
    expect(request.body.query.bool.filter).toContainEqual({
      bool: { must_not: { exists: { field: 'teamWorkspaceId' } } },
    });
  });

  it('filters team lexical results by workspace instead of the author', async () => {
    await workspaceContext.run(
      { id: 'workspace-a', organizationId: 'org-a', userId: 'user-a' },
      () => repository.search('user-a', 'meeting notes', 1, 10),
    );
    const request = searchMock.mock.calls[0]?.[0] as {
      body: { query: { bool: { filter: unknown[] } } };
    };
    expect(request.body.query.bool.filter).toEqual([
      { term: { teamWorkspaceId: 'workspace-a' } },
    ]);
  });

  it('escapes wildcard operators supplied in the search phrase', async () => {
    await repository.search('user-a', 'report*?', 1, 10);
    const request = searchMock.mock.calls[0]?.[0] as {
      body: {
        query: {
          bool: { must: Array<{ bool: { should: unknown[] } }> };
        };
      };
    };
    expect(request.body.query.bool.must[0].bool.should).toContainEqual({
      wildcard: {
        originalFileName: {
          value: '*report\\*\\?*',
          case_insensitive: true,
        },
      },
    });
  });

  it('uses semantic retrieval only when the embedding provider is configured', async () => {
    (embeddingProvider.isConfigured as jest.Mock).mockReturnValue(true);
    embedMock.mockResolvedValue([[0.1, 0.2, 0.3]]);
    prisma.$queryRawUnsafe.mockResolvedValue([
      {
        entityId: 'content-1',
        entityType: 'CONTENT',
        userId: 'user-a',
        contentId: 'content-1',
        title: 'Meeting notes',
        description: null,
        contentType: 'NOTE',
        snippet: 'Discussed launch timeline',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const result = await repository.search('user-a', 'launch planning', 1, 10);
    expect(embedMock).toHaveBeenCalledWith(['launch planning'], {
      userId: 'user-a',
    });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalled();
    expect(result.data[0]?.snippet).toContain('launch timeline');
  });

  it('falls back to lexical results if embedding generation fails', async () => {
    (embeddingProvider.isConfigured as jest.Mock).mockReturnValue(true);
    embedMock.mockRejectedValue(new Error('provider down'));
    await expect(
      repository.search('user-a', 'notes', 1, 10),
    ).resolves.toMatchObject({
      meta: { page: 1, limit: 10 },
    });
  });
});
