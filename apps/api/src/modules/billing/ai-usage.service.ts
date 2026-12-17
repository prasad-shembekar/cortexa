import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiUsageKind, Prisma } from '@prisma/client';
import { workspaceSelection } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import {
  billingPrices,
  organizationPlan,
  PLAN_LIMITS,
} from './billing-entitlements';

export type AiUsageScope = { userId: string } | { workspaceId: string };
export const DEFAULT_DAILY_AI_TOKENS = 150_000;

interface Tokens {
  input: number;
  output: number;
}

function dayStart(now: Date) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export function providerUsage(
  payload: unknown,
  kind: AiUsageKind,
): Tokens | undefined {
  if (typeof payload !== 'object' || !payload || !('usage' in payload)) return;
  const { usage } = payload;
  if (typeof usage !== 'object' || !usage || !('prompt_tokens' in usage))
    return;
  const input = usage.prompt_tokens;
  const output =
    kind === 'EMBEDDING'
      ? 0
      : 'completion_tokens' in usage
        ? usage.completion_tokens
        : null;
  if (
    typeof input === 'number' &&
    Number.isSafeInteger(input) &&
    input >= 0 &&
    input <= 100_000_000 &&
    typeof output === 'number' &&
    Number.isSafeInteger(output) &&
    output >= 0 &&
    output <= 100_000_000
  ) {
    return { input, output };
  }
}

@Injectable()
export class AiUsageService {
  private readonly logger = new Logger(AiUsageService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  reserve(scope: AiUsageScope, kind: AiUsageKind, tokens: Tokens) {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findFirst({
        where:
          'userId' in scope
            ? workspaceSelection(scope.userId)
            : { id: scope.workspaceId },
        select: {
          id: true,
          organizationId: true,
          organization: { select: { deletionRequestedAt: true } },
        },
      });
      if (!workspace || workspace.organization?.deletionRequestedAt)
        throw new NotFoundException('AI workspace is unavailable.');
      if (workspace.organizationId) {
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${workspace.organizationId} FOR UPDATE`;
      } else {
        await tx.$queryRaw`SELECT "id" FROM "Workspace" WHERE "id" = ${workspace.id} FOR UPDATE`;
      }
      const now = new Date();
      const limits = await this.totals(tx, workspace, dayStart(now));
      if (
        limits.inputTokens +
          limits.outputTokens +
          tokens.input +
          tokens.output >
        limits.tokenLimit
      ) {
        throw new HttpException(
          'This workspace has reached today’s AI token budget.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      return tx.aiUsageEvent.create({
        data: {
          workspaceId: workspace.id,
          kind,
          inputTokens: tokens.input,
          outputTokens: tokens.output,
          costMicroUsd: this.cost(kind, tokens),
        },
        select: { id: true, kind: true },
      });
    });
  }

  async settle(
    reservation: { id: string; kind: AiUsageKind } | undefined,
    usage: Tokens | undefined,
  ) {
    if (!reservation) return;
    await this.prisma.aiUsageEvent
      .updateMany({
        where: { id: reservation.id, settledAt: null },
        data: {
          settledAt: new Date(),
          ...(usage
            ? {
                inputTokens: usage.input,
                outputTokens: usage.output,
                costMicroUsd: this.cost(reservation.kind, usage),
                estimated: false,
              }
            : {}),
        },
      })
      .catch(() => {
        this.logger.warn(
          'Provider usage settlement could not be persisted; the estimate remains reserved',
        );
      });
  }

  overview(organizationId: string) {
    return this.totals(this.prisma, { organizationId }, dayStart(new Date()));
  }

  private async totals(
    db: Prisma.TransactionClient,
    scope: { id?: string; organizationId: string | null },
    day: Date,
  ) {
    const plan = await organizationPlan(
      db,
      scope.organizationId,
      billingPrices(this.config),
    );
    const tokenLimit =
      plan === 'FREE'
        ? this.config.get<number>(
            'WORKSPACE_AI_MAX_TOKENS_PER_DAY',
            DEFAULT_DAILY_AI_TOKENS,
          )
        : PLAN_LIMITS[plan].aiTokensPerDay;
    const where = {
      createdAt: { gte: day },
      ...(scope.organizationId
        ? { workspace: { organizationId: scope.organizationId } }
        : { workspaceId: scope.id }),
    };
    const [totals, estimatedRequests] = await Promise.all([
      db.aiUsageEvent.aggregate({
        where,
        _sum: { inputTokens: true, outputTokens: true, costMicroUsd: true },
        _count: { _all: true },
      }),
      db.aiUsageEvent.count({ where: { ...where, estimated: true } }),
    ]);
    return {
      inputTokens: totals._sum.inputTokens ?? 0,
      outputTokens: totals._sum.outputTokens ?? 0,
      costMicroUsd: Number(totals._sum.costMicroUsd ?? 0n),
      requests: totals._count._all,
      estimatedRequests,
      tokenLimit,
    };
  }

  private cost(kind: AiUsageKind, tokens: Tokens) {
    const inputRate =
      kind === 'CHAT'
        ? this.config.get<number>('RESEARCH_INPUT_RATE_MICRO_USD', 1_000_000)
        : this.config.get<number>('RESEARCH_EMBEDDING_RATE_MICRO_USD', 100_000);
    const outputRate = this.config.get<number>(
      'RESEARCH_OUTPUT_RATE_MICRO_USD',
      4_000_000,
    );
    return (
      (BigInt(inputRate) * BigInt(tokens.input) +
        BigInt(outputRate) * BigInt(tokens.output) +
        999_999n) /
      1_000_000n
    );
  }
}
