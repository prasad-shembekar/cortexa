import { Module } from '@nestjs/common';

import { LoggerModule } from '../../common/logger/logger.module';
import { StorageModule } from '../../common/storage/storage.module';
import { PrismaModule } from '../../database/prisma/prisma.module';

import { DocumentChunker } from './document-chunker';
import { DocumentProcessingModule } from './document-processing.module';
import { DocumentProcessingProcessor } from './document-processing.processor';
import { DocumentProcessingOutboxDispatcher } from './document-processing-outbox.dispatcher';
import { DocumentTextExtractor } from './document-text-extractor';

@Module({
  imports: [
    DocumentProcessingModule,
    LoggerModule,
    StorageModule,
    PrismaModule,
  ],
  providers: [
    DocumentChunker,
    DocumentTextExtractor,
    DocumentProcessingProcessor,
    DocumentProcessingOutboxDispatcher,
  ],
})
export class DocumentProcessingWorkerModule {}
