import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { CloudflareR2Service } from '../../common/storage/cloudflare-r2.service';
import { readVerifiedObject } from '../../common/storage/verified-object';
import { PrismaService } from '../../database/prisma/prisma.service';
import { isManagedObject } from '../attachment/managed-object';
import { classifyDocument } from './classify-document';
import { writeDocumentTagSuggestions } from './document-tag-suggestions';
import {
  PREVIEW_INPUT_LIMIT,
  PREVIEW_MIME_TYPES,
  renderDocumentPreview,
} from './render-document-preview';

const MAX_ATTEMPTS = 3;

@Injectable()
export class DocumentPreviewWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: CloudflareR2Service,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.processNext()
        .then((processed) => processed || this.classifyNext())
        .then((processed) => this.schedule(processed ? 200 : 5_000))
        .catch(() => {
          this.logger.warn('Document preview queue is unavailable');
          this.schedule(5_000);
        });
    }, delay);
  }

  async classifyNext(): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const [job] = await tx.$queryRaw<{ id: string; scanDigest: string }[]>`
        SELECT attachment."id", attachment."scanDigest"
        FROM "Attachment" attachment JOIN "Content" content
          ON content."id" = attachment."contentId"
        WHERE attachment."scanState" = 'CLEAN' AND attachment."processingStatus" = 'COMPLETED'
          AND attachment."scanDigest" IS NOT NULL AND content."deletedAt" IS NULL
          AND (attachment."classification" IS NULL OR attachment."tagSuggestionDigest" IS NULL
            OR attachment."tagSuggestionDigest" <> attachment."scanDigest")
        ORDER BY attachment."id" FOR UPDATE OF attachment SKIP LOCKED LIMIT 1
      `;
      if (!job) return false;
      const attachment = await tx.attachment.findUniqueOrThrow({
        where: { id: job.id },
        select: {
          id: true,
          mimeType: true,
          classification: true,
          content: { select: { workspaceId: true } },
          documentChunks: {
            select: { text: true },
            orderBy: { chunkIndex: 'asc' },
            take: 12,
          },
        },
      });
      const text = attachment.documentChunks
        .map((chunk) => chunk.text)
        .join('\n');
      const classification =
        attachment.classification ??
        classifyDocument(text, attachment.mimeType);
      if (!attachment.classification) {
        await tx.attachment.update({
          where: { id: job.id },
          data: { classification },
        });
      }
      await writeDocumentTagSuggestions(
        tx,
        attachment,
        job.scanDigest,
        classification,
        text,
      );
      return true;
    });
  }

  async processNext(render = renderDocumentPreview): Promise<boolean> {
    const [job] = await this.prisma.$queryRaw<
      {
        attachmentId: string;
        sourceDigest: string;
        attempts: number;
      }[]
    >`
      WITH candidate AS (
        SELECT attachment."id", attachment."scanDigest"
        FROM "Attachment" attachment
        JOIN "Content" content ON content."id" = attachment."contentId"
        LEFT JOIN "AttachmentVisualPreview" visual ON visual."attachmentId" = attachment."id"
        WHERE attachment."scanState" = 'CLEAN' AND attachment."scanDigest" IS NOT NULL
          AND attachment."storageProvider" = 'CLOUDFLARE_R2'
          AND attachment."mimeType" IN (${Prisma.join(PREVIEW_MIME_TYPES)})
          AND attachment."size" BETWEEN 1 AND ${PREVIEW_INPUT_LIMIT}
          AND content."deletedAt" IS NULL
          AND (visual."attachmentId" IS NULL OR visual."sourceDigest" <> attachment."scanDigest"
               OR (visual."completedAt" IS NULL AND visual."availableAt" <= NOW()))
        ORDER BY attachment."id" LIMIT 1 FOR UPDATE OF attachment SKIP LOCKED
      )
      INSERT INTO "AttachmentVisualPreview" AS visual
        ("attachmentId", "sourceDigest", "availableAt", "attempts")
      SELECT "id", "scanDigest", NOW() + INTERVAL '2 minutes', 1 FROM candidate
      ON CONFLICT ("attachmentId") DO UPDATE
        SET "sourceDigest" = EXCLUDED."sourceDigest", "availableAt" = EXCLUDED."availableAt",
            "attempts" = CASE WHEN visual."sourceDigest" = EXCLUDED."sourceDigest" THEN visual."attempts" + 1 ELSE 1 END,
            "thumbnail" = NULL, "preview" = NULL, "completedAt" = NULL
      WHERE visual."sourceDigest" <> EXCLUDED."sourceDigest"
        OR (visual."completedAt" IS NULL AND visual."availableAt" <= NOW())
      RETURNING "attachmentId", "sourceDigest", "attempts"
    `;
    if (!job) return false;
    const where = {
      attachmentId: job.attachmentId,
      sourceDigest: job.sourceDigest,
      attempts: job.attempts,
      attachment: {
        scanState: 'CLEAN' as const,
        scanDigest: job.sourceDigest,
        content: { deletedAt: null },
      },
    };
    try {
      const attachment = await this.prisma.attachment.findFirst({
        where: { id: job.attachmentId, ...where.attachment },
      });
      if (!attachment) return true;
      const bytes = isManagedObject(attachment)
        ? await readVerifiedObject(
            this.storage,
            attachment.path,
            attachment.size,
            job.sourceDigest,
            PREVIEW_INPUT_LIMIT,
            AbortSignal.timeout(30_000),
          )
        : null;
      if (!bytes || job.attempts > MAX_ATTEMPTS) {
        await this.prisma.attachmentVisualPreview.updateMany({
          where,
          data: { completedAt: new Date() },
        });
        return true;
      }
      const result = await render(bytes, attachment.mimeType);
      await this.prisma.attachmentVisualPreview.updateMany({
        where,
        data: {
          completedAt: new Date(),
          thumbnail: new Uint8Array(result.thumbnail),
          preview: new Uint8Array(result.preview),
        },
      });
    } catch {
      await this.prisma.attachmentVisualPreview.updateMany({
        where,
        data:
          job.attempts >= MAX_ATTEMPTS
            ? { completedAt: new Date() }
            : { availableAt: new Date(Date.now() + 30_000 * job.attempts) },
      });
      this.logger.warn('Document preview generation failed', {
        attempts: job.attempts,
      });
    }
    return true;
  }
}
