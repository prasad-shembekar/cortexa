import {
  teamWorkspace,
  workspaceScope,
} from '../../common/workspace/workspace-context';
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { OpenSearchService } from '../../common/opensearch/opensearch.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
} from './embedding-provider.interface';
import { SearchEntityType } from './dto/search.dto';

export interface SearchResult {
  entityType: string;
  entityId: string;
  userId: string;
  contentId?: string;
  title?: string;
  description?: string | null;
  name?: string;
  originalFileName?: string;
  extension?: string;
  mimeType?: string;
  contentType?: string;
  snippet?: string;
  createdAt: string;
  updatedAt: string;
  score: number;
}

export interface SearchResponse {
  data: SearchResult[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface RetrievedChunk {
  chunkId: string;
  contentId: string;
  attachmentId: string;
  chunkIndex: number;
  title: string;
  text: string;
  similarity: number;
}

type SearchDocument = Omit<SearchResult, 'score'>;

interface OpenSearchHit {
  _source: SearchDocument;
  _score: number | null;
}

interface OpenSearchSearchResponse {
  hits: {
    total: number | { value: number };
    hits: OpenSearchHit[];
  };
}

interface OpenSearchTransportResponse {
  body: OpenSearchSearchResponse;
}

interface LexicalSearchResult {
  data: SearchResult[];
  total: number;
}

interface SemanticSearchRow {
  entityId: string;
  entityType: string;
  userId: string;
  contentId: string;
  title: string;
  description: string | null;
  contentType: string;
  snippet: string;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class SearchRepository {
  // Keep aligned with SearchIndexService; this is a legacy index identifier.
  // Migrate via an alias/reindex plan before changing the physical index name.
  private readonly indexName = 'information-os';

  constructor(
    private readonly openSearchService: OpenSearchService,
    private readonly prisma: PrismaService,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddingProvider: EmbeddingProvider,
  ) {}

  async search(
    userId: string,
    query: string,
    page: number,
    limit: number,
    type?: SearchEntityType,
  ): Promise<SearchResponse> {
    const candidateLimit = Math.min(Math.max(page * limit * 3, limit * 5), 500);
    const lexicalResult = await this.searchLexical(
      userId,
      query,
      candidateLimit,
      type,
    );
    const lexical = lexicalResult.data;
    let semantic: SearchResult[] = [];

    if (
      this.embeddingProvider.isConfigured() &&
      (!type || type === SearchEntityType.CONTENT)
    ) {
      try {
        const [vector] = await this.embeddingProvider.embed([query], {
          userId,
        });
        if (vector) {
          semantic = await this.searchSemantic(userId, vector, candidateLimit);
        }
      } catch (error) {
        Logger.warn(
          'Semantic retrieval unavailable; returning lexical search results: ' +
            (error instanceof Error ? error.message : 'Unknown provider error'),
          SearchRepository.name,
        );
      }
    }

    const ranked = this.reciprocalRankFusion(lexical, semantic);
    const lexicalKeys = new Set(
      lexical.map((result) => result.entityType + ':' + result.entityId),
    );
    const semanticOnlyCount = semantic.filter(
      (result) => !lexicalKeys.has(result.entityType + ':' + result.entityId),
    ).length;
    const total = lexicalResult.total + semanticOnlyCount;
    const start = (page - 1) * limit;
    const data = ranked.slice(start, start + limit);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async loadSummarySources(
    userId: string,
    contentId: string,
    limit: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const content = await db.content.findFirst({
      where: { id: contentId, ...workspaceScope(userId), deletedAt: null },
      select: { title: true },
    });
    if (!content) throw new NotFoundException('Content not found');

    const chunks = await db.documentChunk.findMany({
      where: {
        contentId,
        attachment: {
          scanState: 'CLEAN',
          contentId,
          content: { ...workspaceScope(userId), deletedAt: null },
        },
      },
      orderBy: [{ chunkIndex: 'asc' }, { attachmentId: 'asc' }],
      take: limit,
      select: {
        id: true,
        attachmentId: true,
        chunkIndex: true,
        text: true,
        attachment: { select: { scanDigest: true } },
      },
    });
    return chunks.map(({ id, attachment, ...chunk }) => ({
      ...chunk,
      chunkId: id,
      contentId,
      title: content.title,
      similarity: null,
      scanDigest: attachment.scanDigest,
    }));
  }

  async retrieveRelevantChunks(
    userId: string,
    query: string,
    limit = 8,
  ): Promise<RetrievedChunk[]> {
    if (!this.embeddingProvider.isConfigured()) {
      throw new ServiceUnavailableException(
        'Semantic retrieval is not configured.',
      );
    }

    const [vector] = await this.embeddingProvider.embed([query], { userId });
    if (!vector) return [];

    const vectorLiteral = '[' + vector.join(',') + ']';
    return this.prisma.$queryRawUnsafe<RetrievedChunk[]>(
      'SELECT chunk."id" AS "chunkId", content."id" AS "contentId", chunk."attachmentId" AS "attachmentId", chunk."chunkIndex" AS "chunkIndex", content."title" AS "title", chunk."text" AS "text", (1 - (embedding."embedding" <=> $1::vector))::float8 AS "similarity" FROM "ChunkEmbedding" AS embedding INNER JOIN "DocumentChunk" AS chunk ON chunk."id" = embedding."chunkId" INNER JOIN "Content" AS content ON content."id" = chunk."contentId" INNER JOIN "Attachment" AS attachment ON attachment."id" = chunk."attachmentId" AND attachment."contentId" = content."id" AND attachment."scanState" = \u0027CLEAN\u0027 INNER JOIN "Workspace" AS workspace ON workspace."id" = content."workspaceId" WHERE embedding."provider" = $3 AND embedding."model" = $4 AND content."deletedAt" IS NULL AND (($6::text IS NULL AND workspace."ownerUserId" = $2 AND embedding."userId" = $2) OR (workspace."id" = $6 AND EXISTS (SELECT 1 FROM "OrganizationMember" AS member WHERE member."organizationId" = workspace."organizationId" AND member."userId" = $2))) ORDER BY embedding."embedding" <=> $1::vector ASC LIMIT $5',
      vectorLiteral,
      userId,
      this.embeddingProvider.providerName,
      this.embeddingProvider.model,
      Math.max(1, Math.min(limit, 12)),
      teamWorkspace(userId)?.id ?? null,
    );
  }

  private async searchLexical(
    userId: string,
    query: string,
    candidateLimit: number,
    type?: SearchEntityType,
  ): Promise<LexicalSearchResult> {
    const client = this.openSearchService.getClient();
    const wildcardQuery = query.toLowerCase().replace(/([\\*?])/g, '\\$1');
    const team = teamWorkspace(userId);
    const filters: object[] = team
      ? [{ term: { teamWorkspaceId: team.id } }]
      : [
          { term: { userId } },
          { bool: { must_not: { exists: { field: 'teamWorkspaceId' } } } },
        ];

    if (type) filters.push({ term: { entityType: type } });

    const rawResponse = await client.search({
      index: this.indexName,
      body: {
        from: 0,
        size: candidateLimit,
        track_total_hits: true,
        query: {
          bool: {
            filter: filters,
            must: [
              {
                bool: {
                  should: [
                    {
                      multi_match: {
                        query,
                        fields: [
                          'title^3',
                          'name^3',
                          'description',
                          'contentType',
                          'extension',
                          'mimeType',
                        ],
                        fuzziness: 'AUTO',
                      },
                    },
                    {
                      match: {
                        originalFileName: { query, fuzziness: 'AUTO' },
                      },
                    },
                    {
                      wildcard: {
                        originalFileName: {
                          value: '*' + wildcardQuery + '*',
                          case_insensitive: true,
                        },
                      },
                    },
                  ],
                  minimum_should_match: 1,
                },
              },
            ],
          },
        },
      },
    });

    const response = rawResponse as unknown as OpenSearchTransportResponse;
    const total =
      typeof response.body.hits.total === 'number'
        ? response.body.hits.total
        : response.body.hits.total.value;

    return {
      total,
      data: response.body.hits.hits.map((hit) => ({
        ...hit._source,
        score: hit._score ?? 0,
      })),
    };
  }

  private async searchSemantic(
    userId: string,
    vector: number[],
    limit: number,
  ): Promise<SearchResult[]> {
    const vectorLiteral = '[' + vector.join(',') + ']';
    const rows = await this.prisma.$queryRawUnsafe<SemanticSearchRow[]>(
      'WITH ranked AS (SELECT content."id" AS "entityId", \u0027CONTENT\u0027 AS "entityType", content."userId" AS "userId", content."id" AS "contentId", content."title" AS "title", content."description" AS "description", content."type"::text AS "contentType", chunk."text" AS "snippet", content."createdAt" AS "createdAt", content."updatedAt" AS "updatedAt", embedding."embedding" <=> $1::vector AS "distance", ROW_NUMBER() OVER (PARTITION BY content."id" ORDER BY embedding."embedding" <=> $1::vector ASC) AS "contentRank" FROM "ChunkEmbedding" AS embedding INNER JOIN "DocumentChunk" AS chunk ON chunk."id" = embedding."chunkId" INNER JOIN "Content" AS content ON content."id" = chunk."contentId" INNER JOIN "Attachment" AS attachment ON attachment."id" = chunk."attachmentId" AND attachment."contentId" = content."id" AND attachment."scanState" = \u0027CLEAN\u0027 INNER JOIN "Workspace" AS workspace ON workspace."id" = content."workspaceId" WHERE embedding."provider" = $3 AND embedding."model" = $4 AND content."deletedAt" IS NULL AND (($6::text IS NULL AND workspace."ownerUserId" = $2 AND embedding."userId" = $2) OR (workspace."id" = $6 AND EXISTS (SELECT 1 FROM "OrganizationMember" AS member WHERE member."organizationId" = workspace."organizationId" AND member."userId" = $2)))) SELECT "entityId", "entityType", "userId", "contentId", "title", "description", "contentType", "snippet", "createdAt", "updatedAt" FROM ranked WHERE "contentRank" = 1 ORDER BY "distance" ASC LIMIT $5',
      vectorLiteral,
      userId,
      this.embeddingProvider.providerName,
      this.embeddingProvider.model,
      limit,
      teamWorkspace(userId)?.id ?? null,
    );

    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      score: 0,
    }));
  }

  private reciprocalRankFusion(
    lexical: SearchResult[],
    semantic: SearchResult[],
  ): SearchResult[] {
    const scores = new Map<string, { result: SearchResult; score: number }>();
    const addRanked = (items: SearchResult[]) => {
      items.forEach((result, index) => {
        const key = result.entityType + ':' + result.entityId;
        const existing = scores.get(key);
        const contribution = 1 / (60 + index + 1);
        if (existing) {
          existing.score += contribution;
          if (!existing.result.snippet && result.snippet) {
            existing.result = { ...existing.result, snippet: result.snippet };
          }
        } else {
          scores.set(key, { result, score: contribution });
        }
      });
    };

    addRanked(lexical);
    addRanked(semantic);

    return [...scores.values()]
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score;
        return left.result.entityId.localeCompare(right.result.entityId);
      })
      .map(({ result, score }) => ({ ...result, score }));
  }
}
