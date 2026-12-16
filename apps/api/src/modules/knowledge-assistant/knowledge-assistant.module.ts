import { Module } from '@nestjs/common';

import { SearchModule } from '../search/search.module';
import { KnowledgeAssistantController } from './knowledge-assistant.controller';
import { KnowledgeAssistantService } from './knowledge-assistant.service';
import { DocumentSummaryService } from './document-summary.service';
import { KnowledgeGraphService } from './knowledge-graph.service';
import { AssistantMemoryController } from './assistant-memory.controller';
import { AssistantMemoryService } from './assistant-memory.service';
import { ResearchWorkflowController } from './research-workflow.controller';
import { ResearchWorkflowService } from './research-workflow.service';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [SearchModule, BillingModule],
  controllers: [
    KnowledgeAssistantController,
    AssistantMemoryController,
    ResearchWorkflowController,
  ],
  providers: [
    KnowledgeAssistantService,
    DocumentSummaryService,
    KnowledgeGraphService,
    AssistantMemoryService,
    ResearchWorkflowService,
  ],
  exports: [KnowledgeAssistantService],
})
export class KnowledgeAssistantModule {}
