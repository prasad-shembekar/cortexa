import { Injectable } from '@nestjs/common';

import { OpenSearchService } from '../../common/opensearch/opensearch.service';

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

type SearchDocument = Omit<SearchResult, 'score'>;

interface OpenSearchHit {
  _source: SearchDocument;
  _score: number | null;
}

interface OpenSearchSearchResponse {
  hits: {
    total:
      | number
      | {
          value: number;
        };
    hits: OpenSearchHit[];
  };
}

interface OpenSearchTransportResponse {
  body: OpenSearchSearchResponse;
}

@Injectable()
export class SearchRepository {
  private readonly indexName = 'information-os';

  constructor(private readonly openSearchService: OpenSearchService) {}

  async search(
    userId: string,
    query: string,
    page: number,
    limit: number,
    type?: SearchEntityType,
  ): Promise<SearchResponse> {
    const client = this.openSearchService.getClient();

    const from = (page - 1) * limit;
    const wildcardQuery = query.toLowerCase().replace(/([\\\\*?])/g, '\\\\$1');

    const filters: object[] = [
      {
        term: {
          userId,
        },
      },
    ];

    if (type) {
      filters.push({
        term: {
          entityType: type,
        },
      });
    }

    const rawResponse = await client.search({
      index: this.indexName,
      body: {
        from,
        size: limit,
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
                        originalFileName: {
                          query,
                          fuzziness: 'AUTO',
                        },
                      },
                    },
                    {
                      wildcard: {
                        originalFileName: {
                          value: `*${wildcardQuery}*`,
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
    const responseBody = response.body;

    const totalHits = responseBody.hits.total;

    const total = typeof totalHits === 'number' ? totalHits : totalHits.value;

    const totalPages = Math.ceil(total / limit);

    const data: SearchResult[] = responseBody.hits.hits.map((hit) => ({
      ...hit._source,
      score: hit._score ?? 0,
    }));

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }
}
