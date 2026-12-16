import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DocumentClassification } from '@prisma/client';
import { IdService } from '../../common/id';
import { workspaceScope } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockVersionedContent } from '../content/content-snapshot';

@Injectable()
export class DocumentOrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdService,
  ) {}

  async suggestions(userId: string, contentId: string) {
    const items = await this.prisma.attachmentTagSuggestion.findMany({
      where: {
        reviewedAt: null,
        attachment: {
          contentId,
          scanState: 'CLEAN',
          content: { ...workspaceScope(userId), deletedAt: null },
        },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 100,
      select: {
        id: true,
        name: true,
        sourceDigest: true,
        attachment: { select: { scanDigest: true, originalFileName: true } },
      },
    });
    return items
      .filter((item) => item.sourceDigest === item.attachment.scanDigest)
      .map(({ id, name, attachment }) => ({
        id,
        name,
        source: attachment.originalFileName,
      }));
  }

  async review(
    userId: string,
    contentId: string,
    suggestionId: string,
    action: 'ACCEPT' | 'DISMISS',
    correction?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const content = await lockVersionedContent(tx, userId, contentId);
      const suggestion = await tx.attachmentTagSuggestion.findFirst({
        where: { id: suggestionId, attachment: { contentId } },
        select: { name: true, sourceDigest: true, attachmentId: true },
      });
      if (!suggestion) throw new NotFoundException('Tag suggestion not found');
      await tx.$queryRaw`
        SELECT "id" FROM "Attachment" WHERE "id" = ${suggestion.attachmentId} FOR SHARE
      `;
      const refreshed = await tx.attachmentTagSuggestion.findFirst({
        where: {
          id: suggestionId,
          reviewedAt: null,
          attachment: {
            scanState: 'CLEAN',
            scanDigest: suggestion.sourceDigest,
          },
        },
        select: { id: true },
      });
      if (!refreshed)
        throw new ConflictException(
          'This suggestion has changed or was already reviewed.',
        );
      if (action === 'ACCEPT') {
        const name = correction ?? suggestion.name;
        const tag = await tx.tag.upsert({
          where: {
            workspaceId_name: { workspaceId: content.workspaceId, name },
          },
          create: {
            id: this.ids.generate(),
            userId,
            workspaceId: content.workspaceId,
            name,
          },
          update: {},
          select: { id: true },
        });
        await tx.contentTag.upsert({
          where: { contentId_tagId: { contentId, tagId: tag.id } },
          create: { contentId, tagId: tag.id },
          update: {},
        });
      }
      await tx.attachmentTagSuggestion.update({
        where: { id: suggestionId },
        data: { reviewedAt: new Date() },
      });
      return { reviewed: true };
    });
  }

  async classify(
    userId: string,
    attachmentId: string,
    classification: DocumentClassification | null,
  ) {
    const result = await this.prisma.attachment.updateMany({
      where: {
        id: attachmentId,
        scanState: 'CLEAN',
        classification: { not: null },
        content: { ...workspaceScope(userId), deletedAt: null },
      },
      data: { classificationOverride: classification },
    });
    if (!result.count)
      throw new NotFoundException('Classified attachment not found');
    return { classification };
  }
}
