import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { workspaceSelection } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';
import { currentTraceParent } from '../../common/telemetry/tracing';
import {
  billingPrices,
  organizationPlan,
  PLAN_LIMITS,
} from '../billing/billing-entitlements';

export const RESEARCH_TIMEOUT_MS = 90_000;
export const RESEARCH_ATTEMPTS = 2;
export const RESEARCH_WINDOW_MS = 10 * 60_000;
export const RESEARCH_MAX_INPUT_BYTES = 36_000;
export const RESEARCH_MAX_OUTPUT_TOKENS = 1_200;
const MAX_DAILY_WORKSPACE_RUNS = 20;
const MAX_PENDING_PER_USER = 10;

const RUN_FIELDS = {
  id: true,
  question: true,
  focuses: true,
  status: true,
  attempts: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface ResearchSourceState {
  id: string;
  text: string;
  attachment: { scanDigest: string | null };
}

export function researchEvidenceHash(text: string, scanDigest: string | null) {
  return createHash('sha256')
    .update(JSON.stringify([scanDigest, text]))
    .digest('hex');
}

export function readResearchSources(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  chunkIds: string[],
) {
  return tx.documentChunk.findMany({
    where: {
      id: { in: chunkIds },
      content: { workspaceId, deletedAt: null },
      attachment: {
        scanState: 'CLEAN',
        content: { workspaceId, deletedAt: null },
      },
    },
    select: {
      id: true,
      text: true,
      attachment: { select: { scanDigest: true } },
    },
  });
}

@Injectable()
export class ResearchWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  list(userId: string) {
    return this.prisma.researchRun.findMany({
      where: this.scope(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
      select: RUN_FIELDS,
    });
  }

  async detail(userId: string, id: string) {
    const row = await this.prisma.researchRun.findFirst({
      where: { ...this.scope(userId), id },
      select: {
        ...RUN_FIELDS,
        result: true,
        workspaceId: true,
        events: {
          orderBy: { sequence: 'asc' },
          select: { id: true, stage: true, createdAt: true },
        },
      },
    });
    if (!row) throw new NotFoundException('Research run not found.');
    const { result, workspaceId, ...summary } = row;
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      return { ...summary, result: null, sourcesChanged: false };
    }
    const sourceHashes = result.sourceHashes;
    if (
      !sourceHashes ||
      typeof sourceHashes !== 'object' ||
      Array.isArray(sourceHashes)
    ) {
      return { ...summary, result: null, sourcesChanged: true };
    }
    const verified = await readResearchSources(
      this.prisma,
      workspaceId,
      Object.keys(sourceHashes),
    );
    if (
      verified.length !== Object.keys(sourceHashes).length ||
      verified.some(
        ({ id: chunkId, text, attachment }) =>
          researchEvidenceHash(text, attachment.scanDigest) !==
          sourceHashes[chunkId],
      )
    ) {
      return { ...summary, result: null, sourcesChanged: true };
    }
    // Confirm membership again before returning persisted provider output.
    const stillVisible = await this.prisma.researchRun.count({
      where: { ...this.scope(userId), id },
    });
    if (!stillVisible) throw new NotFoundException('Research run not found.');
    return {
      ...summary,
      result: { answer: result.answer, citations: result.citations },
      sourcesChanged: false,
    };
  }

  create(userId: string, question: string, focuses: string[] = []) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      const workspace = await tx.workspace.findFirst({
        where: workspaceSelection(userId),
        select: { id: true },
      });
      if (!workspace) throw new NotFoundException('Workspace not found.');
      const pending = await tx.researchRun.count({
        where: {
          userId,
          workspaceId: workspace.id,
          status: { in: ['AWAITING_APPROVAL', 'QUEUED', 'RUNNING'] },
        },
      });
      if (pending >= MAX_PENDING_PER_USER)
        throw new ConflictException(
          'Resolve an existing research run before starting another.',
        );
      return tx.researchRun.create({
        data: {
          workspaceId: workspace.id,
          userId,
          question,
          focuses,
          events: { create: { stage: 'AWAITING_APPROVAL' } },
        },
        select: RUN_FIELDS,
      });
    });
  }

  approve(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      const run = await tx.researchRun.findFirst({
        where: { ...this.scope(userId), id, status: 'AWAITING_APPROVAL' },
        select: {
          workspaceId: true,
          workspace: { select: { organizationId: true } },
        },
      });
      if (!run)
        throw new NotFoundException(
          'Research run awaiting approval not found.',
        );
      const { organizationId } = run.workspace;
      if (organizationId) {
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
      } else {
        await tx.$queryRaw`SELECT "id" FROM "Workspace" WHERE "id" = ${run.workspaceId} FOR UPDATE`;
      }
      const now = new Date();
      const utcDay = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );
      const usage = await tx.researchRun.aggregate({
        where: {
          ...(organizationId
            ? { workspace: { organizationId } }
            : { workspaceId: run.workspaceId }),
          approvedAt: { gte: utcDay },
        },
        _count: { _all: true },
        _sum: { reservedMicroUsd: true },
      });
      const rate = (key: string, fallback: number) =>
        this.config?.get<number>(key) ?? fallback;
      const reservedMicroUsd = Math.ceil(
        (RESEARCH_ATTEMPTS *
          (RESEARCH_MAX_INPUT_BYTES *
            rate('RESEARCH_INPUT_RATE_MICRO_USD', 1_000_000) +
            RESEARCH_MAX_OUTPUT_TOKENS *
              rate('RESEARCH_OUTPUT_RATE_MICRO_USD', 4_000_000) +
            4 * 7_000 * rate('RESEARCH_EMBEDDING_RATE_MICRO_USD', 100_000))) /
          1_000_000,
      );
      const plan = await organizationPlan(
        tx,
        organizationId,
        billingPrices(this.config),
      );
      const runLimit =
        plan === 'FREE'
          ? MAX_DAILY_WORKSPACE_RUNS
          : PLAN_LIMITS[plan].researchRunsPerDay;
      if (
        usage._count._all >= runLimit ||
        (usage._sum.reservedMicroUsd ?? 0) + reservedMicroUsd >
          rate('RESEARCH_DAILY_MAX_MICRO_USD', 2_000_000)
      ) {
        throw new HttpException(
          'This workspace has reached today’s research limit.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const queued = await tx.researchRun.updateMany({
        where: { ...this.scope(userId), id, status: 'AWAITING_APPROVAL' },
        data: {
          status: 'QUEUED',
          traceParent: currentTraceParent(),
          availableAt: now,
          approvedAt: now,
          reservedMicroUsd,
          deadlineAt: new Date(now.getTime() + RESEARCH_WINDOW_MS),
        },
      });
      if (!queued.count)
        throw new ConflictException(
          'Research approval is no longer available.',
        );
      await tx.researchRunEvent.create({
        data: { runId: id, stage: 'APPROVED' },
      });
      return { status: 'QUEUED' as const };
    });
  }

  cancel(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.researchRun.updateMany({
        where: {
          ...this.scope(userId),
          id,
          status: { in: ['AWAITING_APPROVAL', 'QUEUED', 'RUNNING'] },
        },
        data: { status: 'CANCELLED', lease: null, leaseExpiresAt: null },
      });
      if (!changed.count)
        throw new NotFoundException('Cancellable research run not found.');
      await tx.researchRunEvent.create({
        data: { runId: id, stage: 'CANCELLED' },
      });
      return { status: 'CANCELLED' as const };
    });
  }

  private scope(userId: string) {
    return {
      userId,
      workspace: workspaceSelection(userId),
      user: { deletedAt: null },
    };
  }
}
