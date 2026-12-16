import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { SearchModule } from '../search/search.module';
import {
  DeveloperController,
  WorkspaceApiKeysController,
} from './developer.controller';
import { WorkspaceApiKeyGuard } from './workspace-api-key.guard';
import { WorkspaceApiKeyService } from './workspace-api-key.service';

@Module({
  imports: [ContentModule, SearchModule],
  controllers: [DeveloperController, WorkspaceApiKeysController],
  providers: [WorkspaceApiKeyGuard, WorkspaceApiKeyService],
})
export class DeveloperModule {}
