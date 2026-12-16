import {
  teamWorkspace,
  workspaceScope,
} from '../../common/workspace/workspace-context';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ContentType, Prisma, Visibility } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { ContentRepository } from './content.repository';
import { recordWorkspaceActivity } from './workspace-activity';
import {
  compareVersionItems,
  readSnapshotCollections,
  snapshotBlocks,
} from './content-snapshot';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { snapshotAttachmentNames } from './version-files';

@Injectable()
export class ContentHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentRepository: ContentRepository,
  ) {}

  async mentionCandidates(userId: string, contentId: string, query?: string) {
    await this.requireOwnedContent(userId, contentId);
    const team = teamWorkspace(userId);
    if (!team || typeof query !== 'string') return [];
    const name = query.trim();
    if (name.length < 2 || name.length > 50) return [];
    const matches = await this.prisma.organizationMember.findMany({
      where: {
        organizationId: team.organizationId,
        organization: { members: { some: { userId } } },
        userId: { not: userId },
        user: {
          deletedAt: null,
          displayName: { contains: name, mode: 'insensitive' },
        },
      },
      select: { user: { select: { id: true, displayName: true } } },
      orderBy: [{ user: { displayName: 'asc' } }, { userId: 'asc' }],
      take: 8,
    });
    return matches.map(({ user }) => user);
  }

  async listComments(userId: string, contentId: string) {
    await this.requireOwnedContent(userId, contentId);
    return this.prisma.contentComment.findMany({
      where: { contentId, deletedAt: null, parentCommentId: null },
      orderBy: { createdAt: 'asc' },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        replies: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });
  }

  async createComment(
    userId: string,
    contentId: string,
    dto: CreateCommentDto,
  ) {
    const content = await this.requireOwnedContent(userId, contentId);
    const team = teamWorkspace(userId);
    const mentioned = new Set(dto.mentionUserIds ?? []);
    if (mentioned.size && (!team || mentioned.has(userId))) {
      throw new BadRequestException(
        'Mentions must identify other members of this team workspace.',
      );
    }
    let replyRecipient: string | undefined;
    if (dto.parentCommentId) {
      const parent = await this.prisma.contentComment.findFirst({
        where: {
          id: dto.parentCommentId,
          contentId,
          deletedAt: null,
          parentCommentId: null,
        },
        select: { id: true, authorId: true },
      });
      if (!parent) throw new NotFoundException('Parent comment not found');
      if (parent.authorId !== userId) replyRecipient = parent.authorId;
    }

    return this.prisma.$transaction(async (tx) => {
      if (team) {
        const [membership] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "OrganizationMember"
          WHERE "organizationId" = ${team.organizationId} AND "userId" = ${userId}
          FOR KEY SHARE
        `;
        const current =
          membership &&
          (await tx.content.findFirst({
            where: {
              id: contentId,
              ...workspaceScope(userId),
              deletedAt: null,
            },
            select: { id: true },
          }));
        if (!current) throw new NotFoundException('Content not found');
      }
      const comment = await tx.contentComment.create({
        data: {
          id: randomUUID(),
          contentId,
          authorId: userId,
          parentCommentId: dto.parentCommentId,
          body: dto.body.trim(),
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId: team?.organizationId,
          action: 'CONTENT_COMMENT_CREATED',
          resourceType: 'CONTENT_COMMENT',
          resourceId: comment.id,
          metadata: { contentId },
        },
      });

      if (team && (mentioned.size || replyRecipient)) {
        const recipients = new Set(mentioned);
        if (replyRecipient) recipients.add(replyRecipient);
        const members = await tx.organizationMember.findMany({
          where: {
            organizationId: team.organizationId,
            organization: { members: { some: { userId } } },
            userId: { in: [...recipients] },
            user: { deletedAt: null },
          },
          select: {
            userId: true,
            user: {
              select: {
                displayName: true,
                emailVerifiedAt: true,
                notificationEmailEnabled: true,
              },
            },
          },
        });
        const validMentions = members.filter(
          (member) =>
            mentioned.has(member.userId) &&
            comment.body.includes('@' + member.user.displayName),
        );
        if (validMentions.length !== mentioned.size) {
          throw new BadRequestException(
            'One or more mentions no longer match active team members.',
          );
        }
        if (members.length) {
          const notifications = await tx.notification.createManyAndReturn({
            data: members.map((member) => ({
              id: randomUUID(),
              userId: member.userId,
              workspaceId: team.id,
              contentId,
              dedupeKey: `discussion/${comment.id}/${member.userId}`,
              emailAvailableAt:
                member.user.notificationEmailEnabled &&
                member.user.emailVerifiedAt
                  ? new Date()
                  : null,
              type: mentioned.has(member.userId)
                ? 'WORKSPACE_COMMENT_MENTION'
                : 'WORKSPACE_COMMENT_REPLY',
              title: mentioned.has(member.userId)
                ? 'You were mentioned in a workspace discussion'
                : 'New reply in a workspace discussion',
            })),
            skipDuplicates: true,
            select: { id: true, userId: true },
          });
          const subscriptions = await tx.browserPushSubscription.findMany({
            where: {
              userId: { in: notifications.map(({ userId }) => userId) },
              session: { revokedAt: null, expiresAt: { gt: new Date() } },
            },
            select: { id: true, userId: true },
          });
          if (subscriptions.length) {
            const byUser = new Map(
              notifications.map(({ id, userId }) => [userId, id]),
            );
            await tx.browserPushDelivery.createMany({
              data: subscriptions.flatMap(({ id, userId }) => {
                const notificationId = byUser.get(userId);
                return notificationId
                  ? [{ notificationId, subscriptionId: id }]
                  : [];
              }),
            });
          }
        }
      }

      await recordWorkspaceActivity(tx, content, userId, 'COMMENT_ADDED');
      return comment;
    });
  }

  async updateComment(
    userId: string,
    contentId: string,
    commentId: string,
    dto: UpdateCommentDto,
  ) {
    const content = await this.requireOwnedContent(userId, contentId);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.contentComment.updateMany({
        where: {
          id: commentId,
          contentId,
          authorId: userId,
          deletedAt: null,
          content: { ...workspaceScope(userId), deletedAt: null },
        },
        data: { body: dto.body.trim(), editedAt: new Date() },
      });
      if (updated.count !== 1) throw new NotFoundException('Comment not found');
      await recordWorkspaceActivity(tx, content, userId, 'COMMENT_EDITED');
      return tx.contentComment.findUnique({
        where: { id: commentId },
        include: {
          author: { select: { id: true, displayName: true, avatarUrl: true } },
        },
      });
    });
  }

  async deleteComment(userId: string, contentId: string, commentId: string) {
    const content = await this.requireOwnedContent(userId, contentId);
    return this.prisma.$transaction(async (tx) => {
      const deleted = await tx.contentComment.updateMany({
        where: {
          id: commentId,
          contentId,
          authorId: userId,
          deletedAt: null,
          content: { ...workspaceScope(userId), deletedAt: null },
        },
        data: { deletedAt: new Date() },
      });
      if (deleted.count !== 1) throw new NotFoundException('Comment not found');
      await recordWorkspaceActivity(tx, content, userId, 'COMMENT_REMOVED');
      return { id: commentId, deleted: true };
    });
  }

  async listVersions(
    userId: string,
    contentId: string,
    before?: string,
    compact = false,
  ) {
    await this.requireOwnedContent(userId, contentId);
    if (
      before !== undefined &&
      (typeof before !== 'string' || !/^[1-9][0-9]{0,8}$/.test(before))
    ) {
      throw new BadRequestException('Invalid version cursor.');
    }
    const versions = await this.prisma.contentVersion.findMany({
      where: {
        contentId,
        ...(before ? { versionNumber: { lt: Number(before) } } : {}),
      },
      orderBy: { versionNumber: 'desc' },
      ...(compact ? { take: 25 } : {}),
      select: {
        id: true,
        versionNumber: true,
        createdAt: true,
        createdBy: {
          select: { id: true, displayName: true },
        },
        snapshot: true,
      },
    });
    return compact
      ? versions.map(({ snapshot, ...version }) => {
          const fields =
            snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
              ? snapshot
              : {};
          return {
            ...version,
            snapshot: {
              title: fields.title,
              type: fields.type,
              visibility: fields.visibility,
              description: fields.description,
              folderId: fields.folderId,
              format: fields.format,
            },
          };
        })
      : versions;
  }

  async compareVersion(userId: string, contentId: string, versionId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const version = await tx.contentVersion.findFirst({
          where: {
            id: versionId,
            contentId,
            content: { ...workspaceScope(userId), deletedAt: null },
          },
          select: { snapshot: true },
        });
        if (!version) throw new NotFoundException('Content version not found');
        const snapshot = version.snapshot;
        if (
          !snapshot ||
          typeof snapshot !== 'object' ||
          Array.isArray(snapshot)
        ) {
          throw new BadRequestException(
            'The stored content version is invalid',
          );
        }
        const current = await readSnapshotCollections(tx, contentId);
        return {
          blocks: compareVersionItems(snapshot.blocks, current.blocks),
          attachments: compareVersionItems(
            snapshot.attachments,
            current.attachments,
          ),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async restoreVersion(userId: string, contentId: string, versionId: string) {
    await this.requireOwnedContent(userId, contentId);
    const version = await this.prisma.contentVersion.findFirst({
      where: { id: versionId, contentId },
    });
    if (!version) throw new NotFoundException('Content version not found');

    const snapshot = version.snapshot;
    if (
      typeof snapshot !== 'object' ||
      snapshot === null ||
      Array.isArray(snapshot)
    ) {
      throw new BadRequestException('The stored content version is invalid');
    }

    const value = snapshot as Record<string, unknown>;
    if (
      typeof value.title !== 'string' ||
      typeof value.type !== 'string' ||
      typeof value.visibility !== 'string' ||
      !Object.values(ContentType).includes(value.type as ContentType) ||
      !Object.values(Visibility).includes(value.visibility as Visibility)
    ) {
      throw new BadRequestException('The stored content version is incomplete');
    }

    return this.contentRepository.update(
      userId,
      contentId,
      {
        title: value.title,
        description:
          typeof value.description === 'string' ? value.description : null,
        type: value.type as ContentType,
        visibility: value.visibility as Visibility,
        folderId: typeof value.folderId === 'string' ? value.folderId : null,
      },
      {
        id: version.id,
        blocks: snapshotBlocks(contentId, snapshot.blocks),
        files: snapshotAttachmentNames(snapshot.attachments),
      },
    );
  }

  private async requireOwnedContent(userId: string, contentId: string) {
    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        ...workspaceScope(userId),
        deletedAt: null,
      },
    });
    if (!content) throw new NotFoundException('Content not found');
    return content;
  }
}
