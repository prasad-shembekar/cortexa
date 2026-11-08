import { Module } from '@nestjs/common';

import { ContentController } from './content.controller';
import { ContentRepository } from './content.repository';
import { ContentService } from './content.service';
import { ContentHistoryController } from './content-history.controller';
import { ContentHistoryService } from './content-history.service';

@Module({
  controllers: [ContentController, ContentHistoryController],
  providers: [ContentService, ContentRepository, ContentHistoryService],
  exports: [ContentService, ContentRepository, ContentHistoryService],
})
export class ContentModule {}
