import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BlockType,
  ContentType,
  Visibility,
  type Prisma,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { LoggerService } from '../../common/logger/logger.service';
import { workspaceContext } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ContentRepository } from '../content/content.repository';
import {
  lockDeveloperAdmin,
  requireDeveloperAdmin,
} from './developer-authorization';
import {
  integrationCredentialKey,
  openIntegrationCredentials,
} from './integration-credentials';
import {
  fetchIntegrationSource,
  IntegrationSourceError,
} from './integration-source';

const NEVER_SOON_MS = 24 * 60 * 60_000;
const PARAGRAPH_CHARS = 2500;

function importedBlocks(
  text: string,
  source: string,
): Omit<Prisma.ContentBlockCreateManyInput, 'contentId'>[] {
  const characters = Array.from(text);
  const blocks: Omit<Prisma.ContentBlockCreateManyInput, 'contentId'>[] = [
    {
      id: randomUUID(),
      sortOrder: 0,
      type: BlockType.BOOKMARK,
      data: { text: 'View original source', url: source },
    },
  ];
  for (let start = 0; start < characters.length; start += PARAGRAPH_CHARS) {
    blocks.push({
      id: randomUUID(),
      sortOrder: blocks.length,
      type: BlockType.PARAGRAPH,
      data: { text: characters.slice(start, start + PARAGRAPH_CHARS).join('') },
    });
  }
  return blocks;
}

@Injectable()
export class WorkspaceIntegrationWorker
  implements OnModuleInit, OnModuleDestroy
{
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentRepository,
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    if (this.config.get<string>('INTEGRATION_CREDENTIAL_KEY')) this.schedule(0);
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
        (processed) => this.schedule(processed ? 200 : 5000),
        () => {
          this.logger.warn(
            'Integration synchronization queue unavailable; worker will retry',
          );
          this.schedule(10_000);
        },
      );
    }, delay);
  }

  async processNext(fetchSource = fetchIntegrationSource): Promise<boolean> {
    const key = integrationCredentialKey(
      this.config.get<string>('INTEGRATION_CREDENTIAL_KEY'),
    );
    if (!key) return false;
    const lease = randomUUID();
    const [claim] = await this.prisma.$queryRaw<
      { id: string; organizationId: string }[]
    >`
      WITH candidate AS (
        SELECT source."id", workspace."organizationId" FROM "WorkspaceIntegration" source
        JOIN "Workspace" workspace ON workspace."id" = source."workspaceId"
        JOIN "Organization" organization ON organization."id" = workspace."organizationId"
        WHERE source."encryptedToken" IS NOT NULL AND organization."deletionRequestedAt" IS NULL
          AND ((source."status" IN ('QUEUED', 'HEALTHY', 'DEGRADED') AND source."availableAt" <= NOW()) OR
               (source."status" = 'RUNNING' AND source."leaseExpiresAt" <= NOW()))
        ORDER BY source."availableAt", source."id" LIMIT 1 FOR UPDATE OF source SKIP LOCKED
      ) UPDATE "WorkspaceIntegration" source
        SET "status" = 'RUNNING', "lease" = ${lease}, "leaseExpiresAt" = NOW() + INTERVAL '1 minute'
      FROM candidate WHERE source."id" = candidate."id" RETURNING source."id", candidate."organizationId"
    `;
    if (!claim) return false;
    const current = { id: claim.id, status: 'RUNNING' as const, lease };
    const connection = await this.prisma.workspaceIntegration.findFirst({
      where: current,
      include: { content: { select: { deletedAt: true } } },
    });
    if (!connection?.encryptedToken) return true;
    try {
      await requireDeveloperAdmin(
        this.prisma,
        connection.createdById,
        claim.organizationId,
      );
      if (connection.content?.deletedAt)
        throw new IntegrationSourceError('INVALID_CONTENT');
      const token = openIntegrationCredentials(
        key,
        `integration:${connection.id}`,
        connection.encryptedToken,
        integrationCredentialKey(
          this.config.get<string>('INTEGRATION_PREVIOUS_CREDENTIAL_KEY'),
        ),
      );
      const fetched = await fetchSource(
        connection.provider,
        connection.target,
        token,
      );
      await workspaceContext.run(
        {
          id: connection.workspaceId,
          organizationId: claim.organizationId,
          userId: connection.createdById,
        },
        () =>
          this.prisma.$transaction(
            async (tx) => {
              await lockDeveloperAdmin(
                tx,
                connection.createdById,
                claim.organizationId,
              );
              const [locked] = await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "WorkspaceIntegration" WHERE "id" = ${connection.id}
              AND "status" = 'RUNNING' AND "lease" = ${lease} FOR UPDATE
          `;
              if (!locked) return;
              let contentId = connection.contentId;
              if (!contentId || connection.revision !== fetched.revision) {
                const blocks = importedBlocks(fetched.text, fetched.source);
                if (contentId) {
                  const existingContentId = contentId;
                  await this.content.update(
                    connection.createdById,
                    contentId,
                    { description: fetched.source },
                    {
                      id: lease,
                      blocks: blocks.map((block) => ({
                        ...block,
                        contentId: existingContentId,
                      })),
                    },
                    tx,
                  );
                } else {
                  contentId = randomUUID();
                  await this.content.create(
                    contentId,
                    connection.createdById,
                    {
                      title: connection.label,
                      description: fetched.source,
                      type: ContentType.NOTE,
                      visibility: Visibility.PRIVATE,
                    },
                    blocks,
                    tx,
                  );
                }
              }
              await tx.workspaceIntegration.updateMany({
                where: current,
                data: {
                  contentId,
                  revision: fetched.revision,
                  status: 'HEALTHY',
                  lastSyncAt: new Date(),
                  lastError: null,
                  successfulSyncs: { increment: 1 },
                  consecutiveFailures: 0,
                  lease: null,
                  leaseExpiresAt: null,
                  availableAt: new Date(Date.now() + NEVER_SOON_MS),
                },
              });
            },
            { timeout: 15_000 },
          ),
      );
    } catch (failure) {
      const accessLost =
        failure instanceof NotFoundException ||
        failure instanceof ForbiddenException;
      const error =
        failure instanceof IntegrationSourceError
          ? failure.code
          : accessLost
            ? 'ACCESS_REVOKED'
            : 'SYNC_FAILED';
      const attempt = connection.consecutiveFailures + 1;
      const retry =
        attempt <= 3 &&
        (error === 'PROVIDER_UNAVAILABLE' ||
          error === 'RATE_LIMITED' ||
          error === 'SYNC_FAILED');
      await this.prisma.workspaceIntegration.updateMany({
        where: current,
        data: {
          status: accessLost ? 'DISCONNECTED' : 'DEGRADED',
          ...(accessLost ? { encryptedToken: null } : {}),
          lastError: error,
          lastFailureAt: new Date(),
          failedSyncs: { increment: 1 },
          consecutiveFailures: attempt,
          availableAt: retry
            ? new Date(Date.now() + 60_000 * 2 ** (attempt - 1))
            : new Date('9999-12-31T00:00:00.000Z'),
          lease: null,
          leaseExpiresAt: null,
        },
      });
    }
    return true;
  }
}
