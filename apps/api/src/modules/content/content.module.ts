import { Module } from '@nestjs/common';

import { ContentController } from './content.controller';
import { ContentRepository } from './content.repository';
import { ContentService } from './content.service';
import { ContentHistoryController } from './content-history.controller';
import { ContentHistoryService } from './content-history.service';
import {
  WorkspaceActivityController,
  WorkspaceActivityService,
} from './workspace-activity';
import { BulkContentController, BulkContentService } from './bulk-content';
import { ContentLinksController, ContentLinksService } from './content-links';

@Module({
  controllers: [
    ContentController,
    ContentHistoryController,
    WorkspaceActivityController,
    BulkContentController,
    ContentLinksController,
  ],
  providers: [
    ContentService,
    ContentRepository,
    ContentHistoryService,
    WorkspaceActivityService,
    BulkContentService,
    ContentLinksService,
  ],
  exports: [ContentService, ContentRepository, ContentHistoryService],
})
export class ContentModule {}
