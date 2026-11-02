import { Module } from '@nestjs/common';

import { LoggerModule } from '../../common/logger/logger.module';
import { StorageModule } from '../../common/storage/storage.module';
import { PrismaModule } from '../../database/prisma/prisma.module';
import { DocumentChunker } from './document-chunker';
import { DocumentTextExtractor } from './document-text-extractor';
import { DocumentProcessingModule } from './document-processing.module';
import { DocumentProcessingProcessor } from './document-processing.processor';

@Module({
  imports: [DocumentProcessingModule, LoggerModule, StorageModule, PrismaModule],
  providers: [DocumentChunker, DocumentTextExtractor, DocumentProcessingProcessor],
})
export class DocumentProcessingWorkerModule {}