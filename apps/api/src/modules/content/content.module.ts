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

@Module({
  controllers: [
    ContentController,
    ContentHistoryController,
    WorkspaceActivityController,
  ],
  providers: [
    ContentService,
    ContentRepository,
    ContentHistoryService,
    WorkspaceActivityService,
  ],
  exports: [ContentService, ContentRepository, ContentHistoryService],
})
export class ContentModule {}
