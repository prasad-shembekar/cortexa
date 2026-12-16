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
import {
  LibraryTransferController,
  LibraryTransferService,
} from './library-transfer';
import {
  ContentCaptureController,
  ContentCaptureService,
} from './content-capture';

@Module({
  controllers: [
    ContentController,
    ContentHistoryController,
    WorkspaceActivityController,
    BulkContentController,
    ContentLinksController,
    LibraryTransferController,
    ContentCaptureController,
  ],
  providers: [
    ContentService,
    ContentRepository,
    ContentHistoryService,
    WorkspaceActivityService,
    BulkContentService,
    ContentLinksService,
    LibraryTransferService,
    ContentCaptureService,
  ],
  exports: [
    ContentService,
    ContentRepository,
    ContentHistoryService,
    ContentCaptureService,
  ],
})
export class ContentModule {}
