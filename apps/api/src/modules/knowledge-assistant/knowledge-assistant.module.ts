import { Module } from '@nestjs/common';

import { SearchModule } from '../search/search.module';
import { KnowledgeAssistantController } from './knowledge-assistant.controller';
import { KnowledgeAssistantService } from './knowledge-assistant.service';
import { DocumentSummaryService } from './document-summary.service';
import { KnowledgeGraphService } from './knowledge-graph.service';
import { AssistantMemoryController } from './assistant-memory.controller';
import { AssistantMemoryService } from './assistant-memory.service';

@Module({
  imports: [SearchModule],
  controllers: [KnowledgeAssistantController, AssistantMemoryController],
  providers: [
    KnowledgeAssistantService,
    DocumentSummaryService,
    KnowledgeGraphService,
    AssistantMemoryService,
  ],
  exports: [KnowledgeAssistantService],
})
export class KnowledgeAssistantModule {}
