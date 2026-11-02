import { Module } from '@nestjs/common';

import { StorageModule } from '../../common/storage/storage.module';
import { SearchModule } from '../search/search.module';\nimport { DocumentProcessingModule } from '../document-processing/document-processing.module';

import { AttachmentController } from './attachment.controller';
import { ContentAttachmentsController } from './content-attachments.controller';
import { AttachmentRepository } from './attachment.repository';
import { AttachmentService } from './attachment.service';

@Module({
  imports: [StorageModule, SearchModule, DocumentProcessingModule],
  controllers: [AttachmentController, ContentAttachmentsController],
  providers: [AttachmentService, AttachmentRepository],
  exports: [AttachmentService, AttachmentRepository],
})
export class AttachmentModule {}
