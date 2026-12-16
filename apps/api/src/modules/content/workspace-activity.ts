import {
  BadRequestException,
  Controller,
  Get,
  Injectable,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { Prisma, WorkspaceActivityKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import {
  teamWorkspace,
  workspaceSelection,
} from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

export async function recordWorkspaceActivity(
  tx: Prisma.TransactionClient,
  content: { id: string; workspaceId: string },
  actorId: string,
  kind: WorkspaceActivityKind,
): Promise<void> {
  const id = randomUUID();
  await tx.workspaceActivity.create({
    data: {
      id,
      workspaceId: content.workspaceId,
      contentId: content.id,
      actorId,
      kind,
    },
  });
  await tx.$executeRaw`
    INSERT INTO "WebhookDelivery" ("id", "endpointId", "workspaceId", "eventId")
    SELECT gen_random_uuid()::text, endpoint."id", endpoint."workspaceId", ${id}
    FROM "WebhookEndpoint" endpoint
    WHERE endpoint."workspaceId" = ${content.workspaceId}
      AND endpoint."revokedAt" IS NULL AND endpoint."encryptedConfig" IS NOT NULL
      AND ${kind}::"WorkspaceActivityKind" = ANY(endpoint."eventKinds")
    ON CONFLICT ("endpointId", "eventId") DO NOTHING
  `;
}

@Injectable()
export class WorkspaceActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, cursor?: string, scope?: string) {
    if (
      cursor !== undefined &&
      (typeof cursor !== 'string' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(cursor))
    ) {
      throw new BadRequestException('Invalid activity cursor.');
    }
    if (
      scope !== undefined &&
      scope !== 'workspace' &&
      scope !== 'organization'
    ) {
      throw new BadRequestException('Invalid activity scope.');
    }
    const team = teamWorkspace(userId);
    if (scope === 'organization' && !team) {
      throw new BadRequestException(
        'Select a team workspace to view organization activity.',
      );
    }
    const base = {
      workspace:
        scope === 'organization' && team
          ? {
              organizationId: team.organizationId,
              organization: { members: { some: { userId } } },
            }
          : workspaceSelection(userId),
    };
    const pageSize = 25;
    const anchor = cursor
      ? await this.prisma.workspaceActivity.findFirst({
          where: { ...base, id: cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (cursor && !anchor)
      throw new BadRequestException('Invalid activity cursor.');
    const rows = await this.prisma.workspaceActivity.findMany({
      where: {
        ...base,
        ...(anchor
          ? {
              OR: [
                { createdAt: { lt: anchor.createdAt } },
                { createdAt: anchor.createdAt, id: { lt: anchor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: pageSize + 1,
      select: {
        id: true,
        kind: true,
        createdAt: true,
        actor: { select: { displayName: true } },
        workspace: { select: { id: true, name: true } },
        content: { select: { id: true, title: true, deletedAt: true } },
      },
    });
    return {
      events: rows.slice(0, pageSize).map(({ content, ...event }) => ({
        ...event,
        content: content.deletedAt
          ? null
          : { id: content.id, title: content.title },
      })),
      nextCursor: rows.length > pageSize ? rows[pageSize - 1].id : null,
    };
  }
}

@Controller({ path: 'activity', version: '1' })
@UseGuards(JwtAuthGuard)
export class WorkspaceActivityController {
  constructor(private readonly activity: WorkspaceActivityService) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('cursor') cursor?: string,
    @Query('scope') scope?: string,
  ) {
    return this.activity.list(user.sub, cursor, scope);
  }
}
