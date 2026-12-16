import { Module } from '@nestjs/common';

import { SearchModule } from '../search/search.module';
import { KnowledgeAssistantController } from './knowledge-assistant.controller';
import { KnowledgeAssistantService } from './knowledge-assistant.service';
import { DocumentSummaryService } from './document-summary.service';
import { KnowledgeGraphService } from './knowledge-graph.service';

@Module({
  imports: [SearchModule],
  controllers: [KnowledgeAssistantController],
  providers: [
    KnowledgeAssistantService,
    DocumentSummaryService,
    KnowledgeGraphService,
  ],
  exports: [KnowledgeAssistantService],
})
export class KnowledgeAssistantModule {}
