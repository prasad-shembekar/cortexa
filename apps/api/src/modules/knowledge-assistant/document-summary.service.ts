import { ConflictException, Injectable } from '@nestjs/common';
import type { DocumentSummaryStyle, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockVersionedContent } from '../content/content-snapshot';
import { SearchRepository } from '../search/search.repository';
import {
  KnowledgeAssistantService,
  MAX_SOURCES,
} from './knowledge-assistant.service';

@Injectable()
export class DocumentSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchRepository,
    private readonly assistant: KnowledgeAssistantService,
  ) {}

  get(userId: string, contentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { sources, fingerprint } = await this.snapshot(
        tx,
        userId,
        contentId,
      );
      const saved = await tx.documentSummary.findUnique({
        where: { contentId },
      });
      if (!saved)
        return { status: 'EMPTY' as const, hasSources: sources.length > 0 };
      if (!saved.answer || saved.fingerprint !== fingerprint) {
        return {
          status: 'STALE' as const,
          style: saved.style,
          hasSources: sources.length > 0,
        };
      }
      return {
        status: 'READY' as const,
        hasSources: true,
        style: saved.style,
        generatedAt: saved.generatedAt,
        answer: saved.answer,
        citations: this.assistant.buildCitations(sources),
      };
    });
  }

  async generate(
    userId: string,
    contentId: string,
    style: DocumentSummaryStyle,
  ) {
    const initial = await this.prisma.$transaction((tx) =>
      this.snapshot(tx, userId, contentId),
    );
    if (!initial.sources.length)
      throw new ConflictException(
        'Process a scan-approved document before summarizing it.',
      );
    const summary = await this.assistant.summarize(initial.sources, style);
    return this.prisma.$transaction(async (tx) => {
      const current = await this.snapshot(tx, userId, contentId);
      if (initial.fingerprint !== current.fingerprint) {
        throw new ConflictException(
          'The document changed while the summary was generating. Try again.',
        );
      }
      const data = {
        answer: summary.answer,
        fingerprint: current.fingerprint,
        style,
        generatedAt: new Date(),
      };
      const saved = await tx.documentSummary.upsert({
        where: { contentId },
        create: { contentId, ...data },
        update: data,
      });
      return {
        ...summary,
        status: 'READY' as const,
        hasSources: true,
        style,
        generatedAt: saved.generatedAt,
      };
    });
  }

  private async snapshot(
    tx: Prisma.TransactionClient,
    userId: string,
    contentId: string,
  ) {
    const content = await lockVersionedContent(tx, userId, contentId);
    await tx.$queryRaw`
      SELECT "id" FROM "Attachment"
      WHERE "contentId" = ${contentId}
      ORDER BY "id" FOR SHARE
    `;
    const sources = await this.search.loadSummarySources(
      userId,
      contentId,
      MAX_SOURCES,
      tx,
    );
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([content.updatedAt, sources]))
      .digest('hex');
    return { sources, fingerprint };
  }
}
