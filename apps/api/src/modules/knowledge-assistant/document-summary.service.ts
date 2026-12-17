import { ConflictException, Injectable } from '@nestjs/common';
import type { DocumentSummaryStyle } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SearchRepository } from '../search/search.repository';
import { documentSourceSnapshot } from './document-source-snapshot';
import { KnowledgeAssistantService } from './knowledge-assistant.service';

@Injectable()
export class DocumentSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchRepository,
    private readonly assistant: KnowledgeAssistantService,
  ) {}

  get(userId: string, contentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { sources, fingerprint } = await documentSourceSnapshot(
        tx,
        this.search,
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
      documentSourceSnapshot(tx, this.search, userId, contentId),
    );
    if (!initial.sources.length)
      throw new ConflictException(
        'Process a scan-approved document before summarizing it.',
      );
    const summary = await this.assistant.summarize(
      initial.sources,
      style,
      userId,
    );
    return this.prisma.$transaction(async (tx) => {
      const current = await documentSourceSnapshot(
        tx,
        this.search,
        userId,
        contentId,
      );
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
}
