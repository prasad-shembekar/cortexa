import { Module } from '@nestjs/common';

import { SearchController } from './search.controller';
import { SearchIndexService } from './search-index.service';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';

@Module({
  controllers: [SearchController],
  providers: [SearchIndexService, SearchRepository, SearchService],
  exports: [SearchIndexService, SearchRepository, SearchService],
})
export class SearchModule {}
