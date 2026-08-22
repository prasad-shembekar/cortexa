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

    const response = await client.search({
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
                          value: `*${query.toLowerCase()}*`,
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

    const total =
      typeof response.body.hits.total === 'number'
        ? response.body.hits.total
        : (response.body.hits.total?.value ?? 0);

    const totalPages = Math.ceil(total / limit);

    const data = response.body.hits.hits.map((hit: any) => ({
      ...(hit._source as Omit<SearchResult, 'score'>),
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
