import { Module } from '@nestjs/common';

import { SearchModule } from '../search/search.module';
import { KnowledgeAssistantController } from './knowledge-assistant.controller';
import { KnowledgeAssistantService } from './knowledge-assistant.service';

@Module({
  imports: [SearchModule],
  controllers: [KnowledgeAssistantController],
  providers: [KnowledgeAssistantService],
  exports: [KnowledgeAssistantService],
})
export class KnowledgeAssistantModule {}
