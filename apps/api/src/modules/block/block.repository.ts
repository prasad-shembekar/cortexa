import { workspaceScope } from '../../common/workspace/workspace-context';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Content, ContentBlock, Prisma } from '@prisma/client';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

import { CreateBlockDto } from './dto/create-block.dto';
import { MoveBlockDto } from './dto/move-block.dto';
import { ReorderBlockDto } from './dto/reorder-block.dto';
import { UpdateBlockDto } from './dto/update-block.dto';
import { recordWorkspaceActivity } from '../content/workspace-activity';

@Injectable()
export class BlockRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /**
   * Create a block for content owned by a user.
   */
  async create(
    userId: string,
    id: string,
    dto: CreateBlockDto,
  ): Promise<ContentBlock> {
    await this.findContentByIdForUser(userId, dto.contentId);
    if (dto.parentBlockId) {
      const parent = await this.findByIdForUser(userId, dto.parentBlockId);
      if (parent.contentId !== dto.contentId) {
        throw new BadRequestException(
          'Parent block must belong to the same content',
        );
      }
    }

    return this.edit(userId, dto.contentId, (tx) =>
      tx.contentBlock.create({
        data: {
          id,
          contentId: dto.contentId,
          parentBlockId: dto.parentBlockId ?? null,
          type: dto.type,
          sortOrder: dto.sortOrder,
          data: dto.data as Prisma.InputJsonValue,
        },
      }),
    );
  }

  /**
   * Find a block by id.
   */
  async findById(id: string): Promise<ContentBlock> {
    const block = await this.prisma.contentBlock.findUnique({
      where: {
        id,
      },
    });

    return this.throwIfNotFound(block, `Block '${id}' not found`);
  }

  /**
   * Find a block by id and owner.
   */
  async findByIdForUser(
    userId: string,
    blockId: string,
  ): Promise<ContentBlock> {
    const block = await this.prisma.contentBlock.findFirst({
      where: {
        id: blockId,
        content: {
          ...workspaceScope(userId),
          deletedAt: null,
        },
      },
    });

    return this.throwIfNotFound(block, `Block '${blockId}' not found`);
  }

  /**
   * Find blocks for content.
   */
  async findByContent(contentId: string): Promise<ContentBlock[]> {
    return this.prisma.contentBlock.findMany({
      where: {
        contentId,
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });
  }

  /**
   * Find blocks for content owned by a user.
   */
  async findByContentForUser(
    userId: string,
    contentId: string,
  ): Promise<ContentBlock[]> {
    await this.findContentByIdForUser(userId, contentId);

    return this.prisma.contentBlock.findMany({
      where: {
        contentId,
        content: {
          ...workspaceScope(userId),
        },
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });
  }

  /**
   * Check whether a block exists.
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.prisma.contentBlock.count({
      where: {
        id,
      },
    });

    return count > 0;
  }

  /**
   * Update a block owned by a user.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateBlockDto,
  ): Promise<ContentBlock> {
    const existing = await this.findByIdForUser(userId, id);
    if (dto.parentBlockId) {
      const parent = await this.findByIdForUser(userId, dto.parentBlockId);
      if (parent.contentId !== existing.contentId) {
        throw new BadRequestException(
          'Parent block must belong to the same content',
        );
      }
    }

    return this.edit(userId, existing.contentId, (tx) =>
      tx.contentBlock.update({
        where: {
          id,
        },
        data: {
          parentBlockId:
            dto.parentBlockId === undefined ? undefined : dto.parentBlockId,
          type: dto.type,
          sortOrder: dto.sortOrder,
          data: dto.data as Prisma.InputJsonValue | undefined,
        },
      }),
    );
  }

  /**
   * Delete a block owned by a user.
   */
  async delete(userId: string, id: string): Promise<ContentBlock> {
    const block = await this.findByIdForUser(userId, id);

    return this.edit(userId, block.contentId, (tx) =>
      tx.contentBlock.delete({
        where: {
          id,
        },
      }),
    );
  }

  /**
   * Move a block owned by a user.
   */
  async move(
    userId: string,
    id: string,
    dto: MoveBlockDto,
  ): Promise<ContentBlock> {
    const existing = await this.findByIdForUser(userId, id);
    if (dto.parentBlockId) {
      const parent = await this.findByIdForUser(userId, dto.parentBlockId);
      if (parent.contentId !== existing.contentId) {
        throw new BadRequestException(
          'Parent block must belong to the same content',
        );
      }
    }

    return this.edit(userId, existing.contentId, (tx) =>
      tx.contentBlock.update({
        where: {
          id,
        },
        data: {
          parentBlockId: dto.parentBlockId ?? null,
          sortOrder: dto.sortOrder,
        },
      }),
    );
  }

  /**
   * Duplicate a block owned by a user.
   */
  async duplicate(
    userId: string,
    id: string,
    newId: string,
  ): Promise<ContentBlock> {
    const block = await this.findByIdForUser(userId, id);

    return this.edit(userId, block.contentId, async (tx) => {
      const maxOrder = await tx.contentBlock.aggregate({
        where: {
          contentId: block.contentId,
        },
        _max: {
          sortOrder: true,
        },
      });

      return tx.contentBlock.create({
        data: {
          id: newId,

          contentId: block.contentId,

          parentBlockId: block.parentBlockId,

          type: block.type,

          sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,

          collapsed: block.collapsed,

          data: block.data as Prisma.InputJsonValue,
        },
      });
    });
  }

  /**
   * Collapse a block owned by a user.
   */
  async collapse(userId: string, id: string): Promise<ContentBlock> {
    await this.findByIdForUser(userId, id);

    return this.prisma.contentBlock.update({
      where: {
        id,
      },
      data: {
        collapsed: true,
      },
    });
  }

  /**
   * Expand a block owned by a user.
   */
  async expand(userId: string, id: string): Promise<ContentBlock> {
    await this.findByIdForUser(userId, id);

    return this.prisma.contentBlock.update({
      where: {
        id,
      },
      data: {
        collapsed: false,
      },
    });
  }

  /**
   * Reorder blocks owned by a user.
   */
  async reorder(userId: string, dto: ReorderBlockDto): Promise<ContentBlock[]> {
    const existing = await Promise.all(
      dto.blocks.map((block) => this.findByIdForUser(userId, block.id)),
    );
    const first = existing[0];
    if (!first) return [];
    if (
      existing.some(
        (block) =>
          block.contentId !== first.contentId ||
          block.parentBlockId !== first.parentBlockId,
      )
    ) {
      throw new BadRequestException(
        'Blocks must belong to the same content and parent to be reordered',
      );
    }

    // Move to a temporary negative range first so unique(contentId, sortOrder)
    // cannot reject valid swaps while the final order is being applied.
    return this.edit(userId, first.contentId, async (transaction) => {
      await Promise.all(
        dto.blocks.map((block, index) =>
          transaction.contentBlock.update({
            where: { id: block.id },
            data: { sortOrder: -(index + 1) },
          }),
        ),
      );

      return Promise.all(
        dto.blocks.map((block) =>
          transaction.contentBlock.update({
            where: { id: block.id },
            data: { sortOrder: block.sortOrder },
          }),
        ),
      );
    });
  }

  private async edit<T>(
    userId: string,
    contentId: string,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const content = this.throwIfNotFound(
        await tx.content.findFirst({
          where: { id: contentId, ...workspaceScope(userId), deletedAt: null },
          select: { id: true, workspaceId: true },
        }),
        'Content not found',
      );
      const result = await operation(tx);
      await recordWorkspaceActivity(tx, content, userId, 'CONTENT_EDITED');
      return result;
    });
  }

  /**
   * Find content owned by a user.
   */
  private async findContentByIdForUser(
    userId: string,
    contentId: string,
  ): Promise<Content> {
    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        ...workspaceScope(userId),
        deletedAt: null,
      },
    });

    return this.throwIfNotFound(content, `Content '${contentId}' not found`);
  }
}
