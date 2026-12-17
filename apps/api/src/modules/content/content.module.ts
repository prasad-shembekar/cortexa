import { Module } from '@nestjs/common';
import { AttachmentModule } from '../attachment/attachment.module';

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
  LibraryArchiveImportService,
} from './library-transfer';
import {
  ContentCaptureController,
  ContentCaptureService,
} from './content-capture';

@Module({
  imports: [AttachmentModule],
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
    LibraryArchiveImportService,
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
