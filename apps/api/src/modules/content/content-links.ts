import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Matches } from 'class-validator';
import { randomUUID } from 'node:crypto';

import { workspaceScope } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { recordWorkspaceActivity } from './workspace-activity';

class CreateContentLinkDto {
  @Matches(/^[A-Za-z0-9-]{1,64}$/)
  targetId!: string;
}

@Injectable()
export class ContentLinksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    contentId: string,
    direction = 'outgoing',
    cursor?: string,
  ) {
    if (direction !== 'outgoing' && direction !== 'incoming') {
      throw new BadRequestException('Invalid link direction.');
    }
    if (
      cursor !== undefined &&
      (typeof cursor !== 'string' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(cursor))
    ) {
      throw new BadRequestException('Invalid link cursor.');
    }
    const scope = { ...workspaceScope(userId), deletedAt: null };
    const where = {
      source: scope,
      target: scope,
      ...(direction === 'outgoing'
        ? { sourceId: contentId }
        : { targetId: contentId }),
    };
    const item = { id: true, title: true, type: true } as const;
    return this.prisma.$transaction(
      async (tx) => {
        await this.requireContent(tx, userId, contentId);
        const anchor = cursor
          ? await tx.contentLink.findFirst({
              where: { ...where, id: cursor },
              select: { id: true, createdAt: true },
            })
          : null;
        if (cursor && !anchor)
          throw new BadRequestException('Invalid link cursor.');
        const rows = await tx.contentLink.findMany({
          where: {
            ...where,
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
          take: 26,
          select: {
            id: true,
            source: { select: item },
            target: { select: item },
          },
        });
        return {
          items: rows.slice(0, 25).map(({ id, source, target }) => ({
            id,
            content: direction === 'outgoing' ? target : source,
          })),
          nextCursor: rows.length > 25 ? rows[24].id : null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async create(userId: string, sourceId: string, targetId: string) {
    if (sourceId === targetId)
      throw new BadRequestException('Content cannot link to itself.');
    return this.prisma.$transaction(async (tx) => {
      const source = await this.requireContent(tx, userId, sourceId);
      const target = await this.requireContent(tx, userId, targetId);
      if (source.workspaceId !== target.workspaceId)
        throw new NotFoundException('Content not found.');
      const result = await tx.contentLink.createMany({
        data: [
          {
            id: randomUUID(),
            workspaceId: source.workspaceId,
            sourceId,
            targetId,
          },
        ],
        skipDuplicates: true,
      });
      if (result.count)
        await recordWorkspaceActivity(tx, source, userId, 'CONTENT_LINKED');
      return { linked: true };
    });
  }

  async remove(userId: string, sourceId: string, targetId: string) {
    return this.prisma.$transaction(async (tx) => {
      const source = await this.requireContent(tx, userId, sourceId);
      const result = await tx.contentLink.deleteMany({
        where: {
          sourceId,
          targetId,
          workspaceId: source.workspaceId,
          source: { ...workspaceScope(userId), deletedAt: null },
        },
      });
      if (result.count)
        await recordWorkspaceActivity(tx, source, userId, 'CONTENT_UNLINKED');
      return { linked: false };
    });
  }

  private async requireContent(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ) {
    const content = await tx.content.findFirst({
      where: { id, ...workspaceScope(userId), deletedAt: null },
      select: { id: true, workspaceId: true },
    });
    if (!content) throw new NotFoundException('Content not found.');
    return content;
  }
}

@Controller({ path: 'content/:contentId/links', version: '1' })
@UseGuards(JwtAuthGuard)
export class ContentLinksController {
  constructor(private readonly links: ContentLinksService) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Query('direction') direction?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.links.list(user.sub, contentId, direction, cursor);
  }

  @Post()
  @HttpCode(200)
  create(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Body() dto: CreateContentLinkDto,
  ) {
    return this.links.create(user.sub, contentId, dto.targetId);
  }

  @Delete(':targetId')
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
    @Param('targetId') targetId: string,
  ) {
    return this.links.remove(user.sub, contentId, targetId);
  }
}
