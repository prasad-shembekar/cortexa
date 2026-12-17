import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  workspaceScope,
  workspaceSelection,
} from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';

const DEFAULTS = { enabled: false, retentionDays: 30 };
export const MEMORY_RETENTION_DAYS = [7, 30, 90, 365] as const;
const MAX_MEMORIES = 100;
const COMMON_TERMS = new Set([
  'what',
  'when',
  'where',
  'which',
  'about',
  'would',
  'could',
  'should',
  'does',
  'this',
  'that',
  'with',
  'from',
  'have',
  'tell',
  'please',
]);
const MEMORY_SELECT = {
  id: true,
  text: true,
  updatedAt: true,
  createdAt: true,
  expiresAt: true,
  sourceContent: { select: { id: true, title: true } },
} as const;

@Injectable()
export class AssistantMemoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const workspaceId = await this.workspace(this.prisma, userId);
    const preference = await this.prisma.assistantMemoryPreference.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { enabled: true, retentionDays: true },
    });
    const memories = await this.prisma.assistantMemory.findMany({
      where: this.active(userId, workspaceId),
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: MAX_MEMORIES,
      select: MEMORY_SELECT,
    });
    return { preference: preference ?? DEFAULTS, memories };
  }

  preferences(
    userId: string,
    preference: { enabled: boolean; retentionDays: number },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      const workspaceId = await this.workspace(tx, userId);
      await tx.assistantMemoryPreference.upsert({
        where: { userId_workspaceId: { userId, workspaceId } },
        create: { userId, workspaceId, ...preference },
        update: preference,
      });
      // Expired entries must never reappear when retention is extended.
      await tx.assistantMemory.deleteMany({
        where: { userId, workspaceId, expiresAt: { lte: new Date() } },
      });
      await tx.$executeRaw`
        UPDATE "AssistantMemory"
        SET "expiresAt" = "createdAt" + (${preference.retentionDays} * INTERVAL '1 day')
        WHERE "userId" = ${userId} AND "workspaceId" = ${workspaceId}
      `;
      await tx.assistantMemory.deleteMany({
        where: { userId, workspaceId, expiresAt: { lte: new Date() } },
      });
      return preference;
    });
  }

  create(userId: string, text: string, sourceContentId?: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      const workspaceId = await this.workspace(tx, userId);
      const [preference] = await tx.$queryRaw<
        { enabled: boolean; retentionDays: number }[]
      >`
        SELECT "enabled", "retentionDays" FROM "AssistantMemoryPreference"
        WHERE "userId" = ${userId} AND "workspaceId" = ${workspaceId} FOR UPDATE
      `;
      if (!preference?.enabled)
        throw new ConflictException(
          'Enable memory in this workspace before saving an entry.',
        );
      if (sourceContentId) {
        const source = await tx.content.count({
          where: {
            ...workspaceScope(userId),
            workspaceId,
            id: sourceContentId,
            deletedAt: null,
          },
        });
        if (!source) throw new NotFoundException('Memory source not found.');
      }
      const count = await tx.assistantMemory.count({
        where: { userId, workspaceId, expiresAt: { gt: new Date() } },
      });
      if (count >= MAX_MEMORIES)
        throw new ConflictException(
          'This workspace has reached its personal memory limit.',
        );
      return tx.assistantMemory.create({
        data: {
          userId,
          workspaceId,
          sourceContentId,
          text,
          expiresAt: new Date(
            Date.now() + preference.retentionDays * 86_400_000,
          ),
        },
        select: MEMORY_SELECT,
      });
    });
  }

  async edit(userId: string, id: string, text: string) {
    const workspaceId = await this.workspace(this.prisma, userId);
    const result = await this.prisma.assistantMemory.updateMany({
      where: { ...this.active(userId, workspaceId), id },
      data: { text },
    });
    if (!result.count) throw new NotFoundException('Memory entry not found.');
    return { updated: true };
  }

  async remove(userId: string, id: string) {
    const workspaceId = await this.workspace(this.prisma, userId);
    const result = await this.prisma.assistantMemory.deleteMany({
      where: {
        userId,
        workspaceId,
        id,
        preference: { workspace: workspaceSelection(userId) },
      },
    });
    if (!result.count) throw new NotFoundException('Memory entry not found.');
    return { deleted: true };
  }

  async relevant(userId: string, question: string) {
    const terms = [
      ...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []),
    ]
      .filter((term) => !COMMON_TERMS.has(term))
      .slice(0, 12);
    if (!terms.length) return [];
    const workspaceId = await this.workspace(this.prisma, userId);
    const candidates = await this.prisma.assistantMemory.findMany({
      where: {
        ...this.active(userId, workspaceId),
        preference: { enabled: true, workspace: workspaceSelection(userId) },
        AND: [
          {
            OR: terms.map((term) => ({
              text: { contains: term, mode: 'insensitive' },
            })),
          },
        ],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: 20,
      select: { text: true },
    });
    return candidates
      .map(({ text }) => ({
        text,
        matches: terms.filter((term) => text.toLowerCase().includes(term))
          .length,
      }))
      .sort((left, right) => right.matches - left.matches)
      .slice(0, 3)
      .map(({ text }) => text);
  }

  private active(userId: string, workspaceId: string) {
    return {
      userId,
      workspaceId,
      preference: { workspace: workspaceSelection(userId) },
      expiresAt: { gt: new Date() },
      OR: [
        { sourceContentId: null },
        {
          sourceContent: {
            ...workspaceScope(userId),
            workspaceId,
            deletedAt: null,
          },
        },
      ],
    };
  }

  private async workspace(tx: Prisma.TransactionClient, userId: string) {
    const workspace = await tx.workspace.findFirst({
      where: workspaceSelection(userId),
      select: { id: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found.');
    return workspace.id;
  }
}
