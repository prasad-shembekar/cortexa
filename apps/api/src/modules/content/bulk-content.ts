import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Injectable,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type Content,
  Prisma,
  type WorkspaceActivityKind,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { workspaceScope } from '../../common/workspace/workspace-context';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { BulkContentDto } from './dto/bulk-content.dto';
import {
  captureContentVersion,
  lockVersionedContent,
} from './content-snapshot';

function transition(dto: BulkContentDto): {
  activeOnly?: boolean;
  change:
    | Prisma.ContentUpdateManyMutationInput
    | Prisma.ContentUncheckedUpdateManyInput;
  applies: (item: Content) => boolean;
  kind: WorkspaceActivityKind;
} {
  switch (dto.action) {
    case 'ARCHIVE':
      return {
        activeOnly: true,
        change: { archivedAt: new Date() },
        applies: ({ archivedAt }) => !archivedAt,
        kind: 'CONTENT_ARCHIVED',
      };
    case 'UNARCHIVE':
      return {
        activeOnly: true,
        change: { archivedAt: null },
        applies: ({ archivedAt }) => !!archivedAt,
        kind: 'CONTENT_UNARCHIVED',
      };
    case 'TRASH':
      return {
        change: { deletedAt: new Date() },
        applies: ({ deletedAt }) => !deletedAt,
        kind: 'CONTENT_TRASHED',
      };
    case 'RESTORE':
      return {
        change: { deletedAt: null },
        applies: ({ deletedAt }) => !!deletedAt,
        kind: 'CONTENT_RESTORED',
      };
    case 'MOVE':
      if (dto.folderId === undefined)
        throw new BadRequestException(
          'Choose a folder or move to the workspace root.',
        );
      return {
        activeOnly: true,
        change: { folderId: dto.folderId },
        applies: ({ folderId }) => folderId !== dto.folderId,
        kind: 'CONTENT_MOVED',
      };
  }
}

@Injectable()
export class BulkContentService {
  constructor(private readonly prisma: PrismaService) {}

  async apply(userId: string, dto: BulkContentDto) {
    const { activeOnly, change, applies, kind } = transition(dto);
    const scope = workspaceScope(userId);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const where = {
            ...scope,
            id: { in: dto.ids },
            ...(activeOnly ? { deletedAt: null } : {}),
          };
          const items = await tx.content.findMany({ where });
          if (items.length !== dto.ids.length) {
            throw new NotFoundException(
              'One or more selected items are unavailable in this workspace.',
            );
          }
          if (dto.action === 'MOVE' && dto.folderId) {
            const folder = await tx.folder.findFirst({
              where: {
                id: dto.folderId,
                ...scope,
                workspaceId: items[0].workspaceId,
                deletedAt: null,
              },
              select: { id: true },
            });
            if (!folder)
              throw new NotFoundException(
                'The destination folder is unavailable in this workspace.',
              );
          }

          const pending = items.filter(applies);
          const ids = pending.map(({ id }) => id);
          if (!ids.length) return { changedIds: [] };
          if (dto.action === 'MOVE') {
            for (const id of [...ids].sort()) {
              const content = await lockVersionedContent(tx, userId, id);
              await captureContentVersion(tx, content, userId);
            }
          }
          const result = await tx.content.updateMany({
            where: { ...where, id: { in: ids } },
            data: change,
          });
          if (result.count !== ids.length)
            throw new ConflictException(
              'The selected items changed. Reload and try again.',
            );

          await tx.searchOutboxEvent.createMany({
            data: pending.map(({ id, userId: ownerId }) => ({
              entityType: 'CONTENT',
              entityId: id,
              userId: ownerId,
              operation: dto.action === 'TRASH' ? 'DELETE' : 'UPSERT',
            })),
          });
          await tx.workspaceActivity.createMany({
            data: pending.map(({ id, workspaceId }) => ({
              id: randomUUID(),
              contentId: id,
              workspaceId,
              actorId: userId,
              kind,
            })),
          });
          return { changedIds: ids };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 15_000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'The selected items changed. Reload and try again.',
        );
      }
      throw error;
    }
  }
}

@Controller({ path: 'content/bulk', version: '1' })
@UseGuards(JwtAuthGuard)
export class BulkContentController {
  constructor(private readonly bulk: BulkContentService) {}

  @Post()
  @HttpCode(200)
  apply(@CurrentUser() user: JwtPayload, @Body() dto: BulkContentDto) {
    return this.bulk.apply(user.sub, dto);
  }
}
