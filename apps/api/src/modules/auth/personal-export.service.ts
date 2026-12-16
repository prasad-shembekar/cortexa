import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

const MAX_ROWS = 5_000;
const MAX_BYTES = 15 * 1024 * 1024;

@Injectable()
export class PersonalExportService {
  constructor(private readonly prisma: PrismaService) {}

  async export(userId: string) {
    const data = await this.prisma.$transaction(
      async (tx) => {
        const account = await tx.user.findFirst({
          where: { id: userId, deletedAt: null },
          select: {
            id: true,
            email: true,
            emailVerifiedAt: true,
            notificationEmailEnabled: true,
            displayName: true,
            bio: true,
            locale: true,
            timezone: true,
            theme: true,
            createdAt: true,
          },
        });
        if (!account) throw new NotFoundException('Account not found');
        const workspace = await tx.workspace.findUnique({
          where: {
            ownerUserId_slug: { ownerUserId: userId, slug: 'personal' },
          },
          select: { id: true, name: true, createdAt: true },
        });
        if (!workspace)
          throw new NotFoundException('Personal workspace not found');

        const scope = { workspaceId: workspace.id, userId };
        const related = { content: scope };
        const rows = await Promise.all([
          tx.content.count({ where: scope }),
          tx.folder.count({ where: scope }),
          tx.tag.count({ where: scope }),
          tx.contentBlock.count({ where: related }),
          tx.attachment.count({ where: related }),
          tx.contentVersion.count({ where: related }),
          tx.contentComment.count({
            where: { ...related, authorId: userId, deletedAt: null },
          }),
          tx.contentTag.count({ where: { ...related, tag: scope } }),
        ]);
        if (rows.reduce((count, value) => count + value, 0) > MAX_ROWS)
          this.tooLarge();
        const [sizes] = await tx.$queryRaw<{ bytes: bigint }[]>`
        SELECT COALESCE(SUM(size), 0)::bigint AS bytes FROM (
          SELECT octet_length(COALESCE("description", '')) AS size FROM "Content"
            WHERE "workspaceId" = ${workspace.id} AND "userId" = ${userId}
          UNION ALL
          SELECT octet_length(block."data"::text) FROM "ContentBlock" block
            JOIN "Content" content ON content."id" = block."contentId"
            WHERE content."workspaceId" = ${workspace.id} AND content."userId" = ${userId}
          UNION ALL
          SELECT octet_length(version."snapshot"::text) FROM "ContentVersion" version
            JOIN "Content" content ON content."id" = version."contentId"
            WHERE content."workspaceId" = ${workspace.id} AND content."userId" = ${userId}
        ) sizes
      `;
        if (sizes.bytes > BigInt(MAX_BYTES)) this.tooLarge();

        const [
          folders,
          tags,
          contents,
          blocks,
          attachments,
          versions,
          comments,
          assignments,
        ] = await Promise.all([
          tx.folder.findMany({
            where: scope,
            select: {
              id: true,
              name: true,
              description: true,
              parentFolderId: true,
              createdAt: true,
              deletedAt: true,
            },
          }),
          tx.tag.findMany({
            where: scope,
            select: { id: true, name: true, color: true },
          }),
          tx.content.findMany({
            where: scope,
            select: {
              id: true,
              title: true,
              description: true,
              folderId: true,
              type: true,
              visibility: true,
              favorite: true,
              archivedAt: true,
              deletedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
          tx.contentBlock.findMany({
            where: related,
            select: {
              id: true,
              contentId: true,
              parentBlockId: true,
              type: true,
              sortOrder: true,
              data: true,
              collapsed: true,
            },
          }),
          tx.attachment.findMany({
            where: related,
            select: {
              id: true,
              contentId: true,
              originalFileName: true,
              mimeType: true,
              size: true,
              createdAt: true,
            },
          }),
          tx.contentVersion.findMany({
            where: related,
            select: {
              contentId: true,
              versionNumber: true,
              snapshot: true,
              createdAt: true,
            },
          }),
          tx.contentComment.findMany({
            where: { ...related, authorId: userId, deletedAt: null },
            select: {
              id: true,
              contentId: true,
              parentCommentId: true,
              body: true,
              createdAt: true,
              editedAt: true,
            },
          }),
          tx.contentTag.findMany({
            where: { ...related, tag: scope },
            select: { contentId: true, tagId: true },
          }),
        ]);
        return {
          format: 'cortexa.personal-workspace.v1',
          exportedAt: new Date(),
          account,
          workspace,
          folders,
          tags,
          contents,
          blocks,
          attachments,
          versions,
          comments,
          assignments,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 10_000,
      },
    );
    const json = Buffer.from(JSON.stringify(data));
    if (json.length > MAX_BYTES) this.tooLarge();
    return json;
  }

  private tooLarge(): never {
    throw new PayloadTooLargeException(
      'This personal workspace exceeds the interactive export limit.',
    );
  }
}
