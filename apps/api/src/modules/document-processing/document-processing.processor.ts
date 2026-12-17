import { createHash } from 'node:crypto';

import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { UnrecoverableError, type Job } from 'bullmq';
import { DocumentProcessingStatus } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { QUEUE } from '../../common/queue/queue.constants';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from '../attachment/managed-object';
import {
  revokeArchives,
  revokePersonalArchive,
} from '../auth/personal-archive-retention';
import { ClamAvScanner } from './clamav-scanner';
import { classifyDocument } from './classify-document';

import { DocumentChunker } from './document-chunker';
import { DocumentTextExtractor } from './document-text-extractor';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
} from '../search/embedding-provider.interface';

const MAX_EXTRACTED_CHARACTERS = 5_000_000;

interface DocumentJobPayload {
  attachmentId: string;
  userId: string;
}

@Processor(QUEUE.ATTACHMENT_PROCESSING, { concurrency: 3 })
@Injectable()
export class DocumentProcessingProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
    private readonly extractor: DocumentTextExtractor,
    private readonly chunker: DocumentChunker,
    private readonly logger: LoggerService,
    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddingProvider: EmbeddingProvider,
    private readonly scanner: ClamAvScanner,
  ) {
    super();
  }

  async process(job: Job<DocumentJobPayload>): Promise<void> {
    const { attachmentId, userId } = job.data;
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, content: { userId } },
    });

    if (
      !attachment ||
      attachment.scanState === 'QUARANTINED' ||
      (attachment.scanState === 'CLEAN' &&
        attachment.processingStatus === DocumentProcessingStatus.COMPLETED)
    ) {
      return;
    }

    await this.prisma.attachment.update({
      where: { id: attachmentId },
      data: {
        processingStatus: DocumentProcessingStatus.PROCESSING,
        processingError: null,
      },
    });

    try {
      if (!isManagedObject(attachment)) {
        throw new BadRequestException(
          'Document processing requires a managed upload.',
        );
      }

      const file = await this.storage.download(attachment.path);
      if (file.length !== attachment.size) {
        throw new BadRequestException(
          'Stored object size does not match the uploaded attachment metadata.',
        );
      }
      const checksum = createHash('sha256').update(file).digest('hex');
      const expectedDigest = attachment.restoredDigest ?? attachment.checksum;
      if (expectedDigest && checksum !== expectedDigest) {
        throw new BadRequestException(
          'Stored object checksum does not match the uploaded attachment metadata.',
        );
      }
      const scanState = await this.scanner.scan(file);
      await this.prisma.$transaction(async (tx) => {
        const quarantined = scanState === 'QUARANTINED';
        if (quarantined) {
          await tx.$queryRaw`SELECT "id" FROM "Content" WHERE "id" = ${attachment.contentId} FOR UPDATE`;
        }
        const updated = await tx.attachment.updateMany({
          where: { id: attachmentId, scanState: { not: 'QUARANTINED' } },
          data: {
            scanState,
            scanDigest: scanState === 'CLEAN' ? checksum : null,
            ...(scanState === 'QUARANTINED'
              ? {
                  classification: null,
                  classificationOverride: null,
                  tagSuggestionDigest: null,
                  quarantinedAt: new Date(),
                }
              : {}),
            ...(scanState === 'QUARANTINED'
              ? {
                  processingStatus: DocumentProcessingStatus.FAILED,
                  processingError:
                    'The attachment was quarantined by the malware scanner.',
                  processedAt: null,
                }
              : {}),
          },
        });
        if (updated.count !== 1)
          throw new BadRequestException('The attachment is quarantined.');
        if (quarantined) {
          await tx.attachmentTagSuggestion.deleteMany({
            where: { attachmentId },
          });
          await tx.documentSummary.updateMany({
            where: { contentId: attachment.contentId },
            data: { answer: null },
          });
          await tx.contentVersionFile.updateMany({
            where: { storageKey: attachment.path, quarantinedAt: null },
            data: { quarantinedAt: new Date() },
          });
          const content = await tx.content.findUnique({
            where: { id: attachment.contentId },
            select: {
              workspace: {
                select: { ownerUserId: true, organizationId: true },
              },
            },
          });
          if (content?.workspace.ownerUserId) {
            await revokePersonalArchive(tx, content.workspace.ownerUserId);
          }
          if (content?.workspace.organizationId) {
            await revokeArchives(tx, {
              organizationId: content.workspace.organizationId,
            });
          }
        }
        await tx.documentChunk.deleteMany({ where: { attachmentId } });
      });
      if (scanState === 'QUARANTINED') {
        this.logger.warn('Attachment quarantined by malware scanner', {
          attachmentId,
        });
        return;
      }
      const extracted = await this.extractor.extract(file, attachment.mimeType);
      if (extracted.text.length > MAX_EXTRACTED_CHARACTERS) {
        throw new BadRequestException(
          'Extracted document text exceeds the 5 MB processing limit.',
        );
      }

      const chunks = this.chunker.chunk(extracted.text);
      const attachmentMetadata =
        attachment.metadata &&
        typeof attachment.metadata === 'object' &&
        !Array.isArray(attachment.metadata)
          ? attachment.metadata
          : {};

      await this.prisma.$transaction(async (transaction) => {
        // Lock the scanner decision before publishing derived data.
        const releasable = await transaction.attachment.updateMany({
          where: { id: attachmentId, scanState: 'CLEAN', scanDigest: checksum },
          data: { processingStatus: DocumentProcessingStatus.PROCESSING },
        });
        if (releasable.count !== 1) {
          throw new BadRequestException(
            'The attachment is no longer scan-approved.',
          );
        }
        await transaction.documentChunk.deleteMany({ where: { attachmentId } });

        if (chunks.length > 0) {
          await transaction.documentChunk.createMany({
            data: chunks.map((chunk) => ({
              id: `${attachmentId}-${chunk.chunkIndex}`,
              attachmentId,
              contentId: attachment.contentId,
              chunkIndex: chunk.chunkIndex,
              text: chunk.text,
              characterCount: chunk.characterCount,
              startOffset: chunk.startOffset,
              endOffset: chunk.endOffset,
              metadata: { extractionMethod: extracted.extractionMethod },
            })),
          });
        }

        if (chunks.length > 0) {
          await transaction.embeddingOutboxEvent.createMany({
            data: chunks.map((chunk) => ({
              chunkId: `${attachmentId}-${chunk.chunkIndex}`,
              userId,
              provider: this.embeddingProvider.providerName,
              model: this.embeddingProvider.model,
            })),
            skipDuplicates: true,
          });
        }

        await transaction.attachment.update({
          where: { id: attachmentId },
          data: {
            processingStatus: DocumentProcessingStatus.COMPLETED,
            processingError: null,
            processedAt: new Date(),
            classification: classifyDocument(
              extracted.text,
              attachment.mimeType,
            ),
            metadata: {
              ...attachmentMetadata,
              extractionMethod: extracted.extractionMethod,
              extractedCharacterCount: extracted.text.length,
              chunkCount: chunks.length,
            },
          },
        });
      });

      this.logger.info('Document processing completed', {
        attachmentId,
        userId,
        chunkCount: chunks.length,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown document processing error';
      const terminal =
        error instanceof BadRequestException ||
        job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

      if (terminal) {
        await this.prisma.attachment.update({
          where: { id: attachmentId },
          data: {
            processingStatus: DocumentProcessingStatus.FAILED,
            processingError: message.slice(0, 2000),
          },
        });
      }

      this.logger.error('Document processing attempt failed', {
        attachmentId,
        userId,
        terminal,
        error,
      });
      if (terminal) {
        throw new UnrecoverableError(message);
      }
      throw error;
    }
  }
}
