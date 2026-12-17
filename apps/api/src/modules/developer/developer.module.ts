import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { SearchModule } from '../search/search.module';
import {
  DeveloperController,
  WorkspaceApiKeysController,
} from './developer.controller';
import { WorkspaceApiKeyGuard } from './workspace-api-key.guard';
import { WorkspaceApiKeyService } from './workspace-api-key.service';
import { WorkspaceWebhookController } from './workspace-webhook.controller';
import { WorkspaceWebhookService } from './workspace-webhook.service';
import { WorkspaceIntegrationController } from './workspace-integration.controller';
import { WorkspaceIntegrationService } from './workspace-integration.service';

@Module({
  imports: [ContentModule, SearchModule],
  controllers: [
    DeveloperController,
    WorkspaceApiKeysController,
    WorkspaceWebhookController,
    WorkspaceIntegrationController,
  ],
  providers: [
    WorkspaceApiKeyGuard,
    WorkspaceApiKeyService,
    WorkspaceWebhookService,
    WorkspaceIntegrationService,
  ],
})
export class DeveloperModule {}
