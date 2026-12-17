import {
  ForbiddenException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { LoggerService } from '../../common/logger/logger.service';
import { TraceService } from '../../common/telemetry/tracing';
import { workspaceContext } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  SearchRepository,
  type RetrievedChunk,
} from '../search/search.repository';
import {
  KnowledgeAssistantService,
  MAX_SOURCES,
} from './knowledge-assistant.service';
import {
  readResearchSources,
  researchEvidenceHash,
  RESEARCH_ATTEMPTS,
  RESEARCH_TIMEOUT_MS,
} from './research-workflow.service';

interface ResearchClaim {
  id: string;
  userId: string;
  workspaceId: string;
  question: string;
  focuses: string[];
  attempts: number;
  deadlineAt: Date;
  traceParent: string | null;
}

@Injectable()
export class ResearchWorkflowWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchRepository,
    private readonly assistant: KnowledgeAssistantService,
    private readonly logger: LoggerService,
    @Optional() private readonly traces?: TraceService,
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
      this.active = this.processNext().then(
        (processed) => this.schedule(processed ? 100 : 3_000),
        () => {
          this.logger.warn('Research queue unavailable; worker will retry');
          this.schedule(5_000);
        },
      );
    }, delay);
  }

  async processNext(): Promise<boolean> {
    const lease = randomUUID();
    const claimed = await this.prisma.$transaction(async (tx) => {
      const [expired] = await tx.$queryRaw<{ id: string }[]>`
        WITH expired AS (
          SELECT "id" FROM "ResearchRun"
          WHERE "status" IN ('QUEUED', 'RUNNING') AND
            ("deadlineAt" <= NOW() OR ("leaseExpiresAt" <= NOW() AND "attempts" >= ${RESEARCH_ATTEMPTS}))
          ORDER BY "deadlineAt", "id" LIMIT 1 FOR UPDATE SKIP LOCKED
        ) UPDATE "ResearchRun" run SET "status" = 'FAILED', "lease" = NULL,
          "leaseExpiresAt" = NULL, "updatedAt" = NOW()
        FROM expired WHERE run."id" = expired."id" RETURNING run."id"
      `;
      if (expired) {
        await tx.researchRunEvent.create({
          data: { runId: expired.id, stage: 'DEADLINE_EXCEEDED' },
        });
        return { expired: true as const };
      }
      const [run] = await tx.$queryRaw<ResearchClaim[]>`
        WITH candidate AS (
          SELECT "id" FROM "ResearchRun" WHERE "deadlineAt" > NOW() AND "attempts" < ${RESEARCH_ATTEMPTS}
            AND (("status" = 'QUEUED' AND "availableAt" <= NOW()) OR
                 ("status" = 'RUNNING' AND "leaseExpiresAt" <= NOW()))
          ORDER BY "availableAt", "id" LIMIT 1 FOR UPDATE SKIP LOCKED
        ) UPDATE "ResearchRun" run SET "status" = 'RUNNING', "attempts" = run."attempts" + 1, "lease" = ${lease},
          "leaseExpiresAt" = NOW() + INTERVAL '100 seconds', "updatedAt" = NOW()
        FROM candidate WHERE run."id" = candidate."id"
        RETURNING run."id", run."workspaceId", run."userId", run."question", run."focuses", run."attempts", run."deadlineAt", run."traceParent"
      `;
      if (!run) return null;
      await tx.researchRunEvent.create({
        data: { runId: run.id, stage: 'SEARCHING' },
      });
      return { run };
    });
    if (!claimed) return false;
    if ('expired' in claimed) return true;
    const { run } = claimed;
    const span = this.traces?.start(run.traceParent, 5);
    const execute = () => this.processClaim(run, lease, span);
    if (span) return span.run(execute);
    return execute();
  }

  private async processClaim(
    run: ResearchClaim,
    lease: string,
    span?: ReturnType<TraceService['start']>,
  ) {
    const cancelled = new AbortController();
    const timeout = AbortSignal.timeout(
      Math.max(
        1,
        Math.min(RESEARCH_TIMEOUT_MS, run.deadlineAt.getTime() - Date.now()),
      ),
    );
    const signal = AbortSignal.any([timeout, cancelled.signal]);
    let monitor: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      monitor = setTimeout(() => {
        void this.workspace(this.prisma, run, lease).then(
          (workspace) => {
            if (!workspace) cancelled.abort();
            else if (!signal.aborted) watch();
          },
          () => cancelled.abort(),
        );
      }, 2000);
    };
    watch();
    try {
      const workspace = await this.workspace(this.prisma, run, lease);
      if (!workspace)
        throw new ForbiddenException('Research workspace access was revoked.');
      const execute = () => this.run(run, lease, signal);
      if (workspace.organizationId) {
        await workspaceContext.run(
          {
            id: run.workspaceId,
            organizationId: workspace.organizationId,
            userId: run.userId,
          },
          execute,
        );
      } else {
        await execute();
      }
    } catch (error) {
      span?.finish('research.execute', true);
      const retry =
        !(
          error instanceof ForbiddenException ||
          error instanceof PayloadTooLargeException
        ) &&
        run.attempts < RESEARCH_ATTEMPTS &&
        run.deadlineAt.getTime() > Date.now() + 15_000;
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.researchRun.updateMany({
          where: { id: run.id, status: 'RUNNING', lease },
          data: {
            status: retry ? 'QUEUED' : 'FAILED',
            availableAt: new Date(Date.now() + 10_000),
            lease: null,
            leaseExpiresAt: null,
          },
        });
        if (changed.count) {
          await tx.researchRunEvent.create({
            data: { runId: run.id, stage: retry ? 'RETRY_QUEUED' : 'FAILED' },
          });
        }
      });
      this.logger.warn('Research attempt ended', { runId: run.id, retry });
    } finally {
      span?.finish('research.execute', false);
      cancelled.abort();
      clearTimeout(monitor);
    }
    return true;
  }

  private async run(run: ResearchClaim, lease: string, signal: AbortSignal) {
    const topics = run.focuses.length
      ? run.focuses
      : ['key evidence', 'decisions and limitations'];
    const queries = [
      run.question,
      ...topics.map((topic) => `${run.question}\n${topic}`),
    ];
    const batches: RetrievedChunk[][] = [];
    for (const question of queries) {
      signal.throwIfAborted();
      batches.push(
        await this.search.retrieveRelevantChunks(run.userId, question, 5),
      );
    }
    const samples = new Map<string, RetrievedChunk>();
    for (let index = 0; index < 5 && samples.size < MAX_SOURCES; index++) {
      for (const batch of batches) {
        const candidate = batch[index];
        if (candidate && !samples.has(candidate.chunkId))
          samples.set(candidate.chunkId, candidate);
        if (samples.size >= MAX_SOURCES) break;
      }
    }
    signal.throwIfAborted();
    const before = await readResearchSources(this.prisma, run.workspaceId, [
      ...samples.keys(),
    ]);
    const available = new Map(before.map((source) => [source.id, source]));
    const sources = [...samples.values()].filter(
      (sample) => available.get(sample.chunkId)?.text === sample.text,
    );
    const sourceHashes = Object.fromEntries(
      sources.map(({ chunkId, text }) => [
        chunkId,
        researchEvidenceHash(
          text,
          available.get(chunkId)?.attachment.scanDigest ?? null,
        ),
      ]),
    );
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.workspace(tx, run, lease)))
        throw new ForbiddenException('Research workspace access was revoked.');
      const current = await tx.researchRun.updateMany({
        where: {
          id: run.id,
          status: 'RUNNING',
          lease,
          deadlineAt: { gt: new Date() },
        },
        data: { updatedAt: new Date() },
      });
      if (!current.count)
        throw new ForbiddenException('Research is no longer active.');
      await tx.researchRunEvent.create({
        data: { runId: run.id, stage: 'SYNTHESIZING' },
      });
    });
    signal.throwIfAborted();
    const result = await this.assistant.research(
      run.question,
      sources,
      signal,
      run.userId,
    );
    signal.throwIfAborted();
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.workspace(tx, run, lease)))
        throw new ForbiddenException('Research workspace access was revoked.');
      const current = await readResearchSources(
        tx,
        run.workspaceId,
        Object.keys(sourceHashes),
      );
      if (
        current.length !== sources.length ||
        current.some(
          ({ id, text, attachment }) =>
            researchEvidenceHash(text, attachment.scanDigest) !==
            sourceHashes[id],
        )
      ) {
        throw new Error('Research sources changed');
      }
      const changed = await tx.researchRun.updateMany({
        where: {
          id: run.id,
          status: 'RUNNING',
          lease,
          deadlineAt: { gt: new Date() },
        },
        data: {
          status: 'COMPLETED',
          lease: null,
          leaseExpiresAt: null,
          result: {
            answer: result.answer,
            citations: result.citations.map((citation) => ({ ...citation })),
            sourceHashes,
          },
        },
      });
      if (changed.count)
        await tx.researchRunEvent.create({
          data: { runId: run.id, stage: 'COMPLETED' },
        });
    });
  }

  private async workspace(
    tx: Prisma.TransactionClient,
    run: ResearchClaim,
    lease: string,
  ) {
    const active = await tx.researchRun.findFirst({
      where: {
        id: run.id,
        status: 'RUNNING',
        lease,
        deadlineAt: { gt: new Date() },
        user: { deletedAt: null },
        workspace: {
          OR: [
            { ownerUserId: run.userId, organizationId: null, slug: 'personal' },
            { organization: { members: { some: { userId: run.userId } } } },
          ],
        },
      },
      select: { workspace: { select: { organizationId: true } } },
    });
    return active?.workspace;
  }
}
