import { Module } from '@nestjs/common';

import { SearchController } from './search.controller';
import { SearchIndexService } from './search-index.service';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';
import { EMBEDDING_PROVIDER } from './embedding-provider.interface';
import { OpenAICompatibleEmbeddingProvider } from './openai-compatible-embedding.provider';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [BillingModule],
  controllers: [SearchController],
  providers: [
    SearchIndexService,
    SearchRepository,
    SearchService,
    OpenAICompatibleEmbeddingProvider,
    {
      provide: EMBEDDING_PROVIDER,
      useExisting: OpenAICompatibleEmbeddingProvider,
    },
  ],
  exports: [
    SearchIndexService,
    SearchRepository,
    SearchService,
    EMBEDDING_PROVIDER,
  ],
})
export class SearchModule {}
