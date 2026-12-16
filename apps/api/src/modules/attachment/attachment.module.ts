import { Module } from '@nestjs/common';

import { StorageModule } from '../../common/storage/storage.module';

import { AttachmentController } from './attachment.controller';
import { ContentAttachmentsController } from './content-attachments.controller';
import { AttachmentRepository } from './attachment.repository';
import { AttachmentService } from './attachment.service';
import { AttachmentBatchController } from './attachment-batch.controller';
import { AttachmentBatchService } from './attachment-batch.service';
import { DocumentOrganizationController } from './document-organization.controller';
import { DocumentOrganizationService } from './document-organization.service';

@Module({
  imports: [StorageModule],
  controllers: [
    AttachmentController,
    ContentAttachmentsController,
    AttachmentBatchController,
    DocumentOrganizationController,
  ],
  providers: [
    AttachmentService,
    AttachmentRepository,
    AttachmentBatchService,
    DocumentOrganizationService,
  ],
  exports: [AttachmentService, AttachmentRepository],
})
export class AttachmentModule {}
