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
        const { account, workspace } = await personalExportScope(tx, userId);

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
          tx.contentLink.count({ where: { source: scope, target: scope } }),
          tx.assistantMemory.count({
            where: { ...scope, expiresAt: { gt: new Date() } },
          }),
          tx.assistantMemoryPreference.count({ where: scope }),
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
          UNION ALL
          SELECT octet_length(COALESCE(summary."answer", '')) FROM "DocumentSummary" summary
            JOIN "Content" content ON content."id" = summary."contentId"
            WHERE content."workspaceId" = ${workspace.id} AND content."userId" = ${userId}
          UNION ALL
          SELECT octet_length(memory."text") FROM "AssistantMemory" memory
            WHERE memory."workspaceId" = ${workspace.id} AND memory."userId" = ${userId}
              AND memory."expiresAt" > NOW()
        ) sizes
      `;
        if (sizes.bytes > BigInt(MAX_BYTES)) this.tooLarge();

        const collections = personalExportCollections(tx, scope);
        const [
          folders,
          tags,
          contents,
          blocks,
          attachments,
          versions,
          comments,
          assignments,
          links,
          assistantMemories,
          assistantMemoryPreferences,
        ] = await Promise.all([
          collections.folders(),
          collections.tags(),
          collections.contents(),
          collections.blocks(),
          collections.attachments(),
          collections.versions(),
          collections.comments(),
          collections.assignments(),
          collections.links(),
          collections.assistantMemories(),
          collections.assistantMemoryPreferences(),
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
          links,
          assistantMemories,
          assistantMemoryPreferences,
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

export async function personalExportScope(
  tx: Prisma.TransactionClient,
  userId: string,
) {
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
      organizationId: null,
    },
    select: { id: true, name: true, createdAt: true },
  });
  if (!workspace) throw new NotFoundException('Personal workspace not found');
  return { account, workspace };
}

export function personalExportCollections(
  tx: Prisma.TransactionClient,
  scope: { userId?: string; workspaceId: string },
  activeOnly = false,
) {
  const activeScope = activeOnly ? { ...scope, deletedAt: null } : scope;
  const related = { content: activeScope };
  return {
    assistantMemories: (page?: { skip: number; take: number }) =>
      scope.userId
        ? tx.assistantMemory.findMany({
            where: { ...scope, expiresAt: { gt: new Date() } },
            orderBy: { id: 'asc' },
            ...page,
            select: {
              id: true,
              text: true,
              sourceContentId: true,
              createdAt: true,
              expiresAt: true,
            },
          })
        : Promise.resolve([]),
    assistantMemoryPreferences: (page?: { skip: number; take: number }) =>
      scope.userId
        ? tx.assistantMemoryPreference.findMany({
            where: scope,
            orderBy: { userId: 'asc' },
            ...page,
            select: { enabled: true, retentionDays: true },
          })
        : Promise.resolve([]),
    folders: (page?: { skip: number; take: number }) =>
      tx.folder.findMany({
        where: activeScope,
        orderBy: { id: 'asc' },
        ...page,
        select: {
          id: true,
          name: true,
          description: true,
          parentFolderId: true,
          createdAt: true,
          deletedAt: true,
        },
      }),
    tags: (page?: { skip: number; take: number }) =>
      tx.tag.findMany({
        where: scope,
        orderBy: { id: 'asc' },
        ...page,
        select: { id: true, name: true, color: true },
      }),
    contents: (page?: { skip: number; take: number }) =>
      tx.content.findMany({
        where: activeScope,
        orderBy: { id: 'asc' },
        ...page,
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
          documentSummary: scope.userId
            ? { select: { answer: true, style: true, generatedAt: true } }
            : false,
        },
      }),
    blocks: (page?: { skip: number; take: number }) =>
      tx.contentBlock.findMany({
        where: related,
        orderBy: { id: 'asc' },
        ...page,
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
    attachments: (page?: { skip: number; take: number }) =>
      tx.attachment.findMany({
        where: related,
        orderBy: { id: 'asc' },
        ...page,
        select: {
          id: true,
          contentId: true,
          originalFileName: true,
          mimeType: true,
          size: true,
          createdAt: true,
        },
      }),
    versions: (page?: { skip: number; take: number }) =>
      tx.contentVersion.findMany({
        where: related,
        orderBy: { id: 'asc' },
        ...page,
        select: {
          contentId: true,
          versionNumber: true,
          snapshot: true,
          createdAt: true,
        },
      }),
    comments: (page?: { skip: number; take: number }) =>
      tx.contentComment.findMany({
        where: { ...related, authorId: scope.userId, deletedAt: null },
        orderBy: { id: 'asc' },
        ...page,
        select: {
          id: true,
          contentId: true,
          parentCommentId: true,
          body: true,
          createdAt: true,
          editedAt: true,
        },
      }),
    links: (page?: { skip: number; take: number }) =>
      tx.contentLink.findMany({
        where: { source: activeScope, target: activeScope },
        orderBy: { id: 'asc' },
        ...page,
        select: { id: true, sourceId: true, targetId: true, createdAt: true },
      }),
    assignments: (page?: { skip: number; take: number }) =>
      tx.contentTag.findMany({
        where: { ...related, tag: scope },
        orderBy: [{ contentId: 'asc' }, { tagId: 'asc' }],
        ...page,
        select: { contentId: true, tagId: true },
      }),
  };
}
