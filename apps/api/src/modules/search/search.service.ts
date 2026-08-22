import { Injectable } from '@nestjs/common';

import { SearchRepository, SearchResponse } from './search.repository';

import { SearchDto } from './dto/search.dto';

@Injectable()
export class SearchService {
  constructor(private readonly searchRepository: SearchRepository) {}

  async search(userId: string, query: SearchDto): Promise<SearchResponse> {
    return this.searchRepository.search(
      userId,
      query.q,
      query.page,
      query.limit,
      query.type,
    );
  }
}
