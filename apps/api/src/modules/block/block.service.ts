import { BadRequestException, Injectable } from '@nestjs/common';
import { ContentBlock } from '@prisma/client';

import { LoggerService } from '../../common/logger/logger.service';
import { IdService } from '../../common/id';

import { BlockRepository } from './block.repository';
import { CreateBlockDto } from './dto/create-block.dto';
import { MoveBlockDto } from './dto/move-block.dto';
import { ReorderBlockDto } from './dto/reorder-block.dto';
import { UpdateBlockDto } from './dto/update-block.dto';

@Injectable()
export class BlockService {
  constructor(
    private readonly blockRepository: BlockRepository,

    private readonly idService: IdService,

    private readonly logger: LoggerService,
  ) {}

  /**
   * Create a block for authenticated user content.
   */
  async create(userId: string, dto: CreateBlockDto): Promise<ContentBlock> {
    this.logger.info('Creating block for content', {
      userId,
      contentId: dto.contentId,
    });

    if (dto.parentBlockId !== undefined && dto.parentBlockId !== null) {
      await this.blockRepository.findByIdForUser(userId, dto.parentBlockId);
    }

    return this.blockRepository.create(userId, this.idService.generate(), dto);
  }

  /**
   * Retrieve a block owned by the authenticated user.
   */
  async findOne(userId: string, id: string): Promise<ContentBlock> {
    this.logger.info('Fetching block', {
      userId,
      blockId: id,
    });

    return this.blockRepository.findByIdForUser(userId, id);
  }

  /**
   * Retrieve blocks for content owned by the authenticated user.
   */
  async findByContent(
    userId: string,
    contentId: string,
  ): Promise<ContentBlock[]> {
    this.logger.info('Fetching blocks for content', {
      userId,
      contentId,
    });

    return this.blockRepository.findByContentForUser(userId, contentId);
  }

  /**
   * Update a block owned by the authenticated user.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateBlockDto,
  ): Promise<ContentBlock> {
    this.logger.info('Updating block', {
      userId,
      blockId: id,
    });

    if (dto.parentBlockId !== undefined && dto.parentBlockId !== null) {
      await this.blockRepository.findByIdForUser(userId, dto.parentBlockId);
      if (await this.isDescendantBlock(userId, id, dto.parentBlockId)) {
        throw new BadRequestException(
          'Block cannot be moved into its descendant',
        );
      }
    }

    return this.blockRepository.update(userId, id, dto);
  }

  /**
   * Delete a block owned by the authenticated user.
   */
  async delete(userId: string, id: string): Promise<ContentBlock> {
    this.logger.info('Deleting block', {
      userId,
      blockId: id,
    });

    return this.blockRepository.delete(userId, id);
  }

  /**
   * Move a block owned by the authenticated user.
   */
  async move(
    userId: string,
    id: string,
    dto: MoveBlockDto,
  ): Promise<ContentBlock> {
    this.logger.info('Moving block', {
      userId,
      blockId: id,
    });

    if (dto.parentBlockId === id) {
      throw new BadRequestException('Block cannot be moved into itself');
    }

    if (dto.parentBlockId !== undefined && dto.parentBlockId !== null) {
      await this.blockRepository.findByIdForUser(userId, dto.parentBlockId);

      if (await this.isDescendantBlock(userId, id, dto.parentBlockId)) {
        throw new BadRequestException(
          'Block cannot be moved into its descendant',
        );
      }
    }

    return this.blockRepository.move(userId, id, dto);
  }

  /**
   * Reorder blocks owned by the authenticated user.
   */
  async reorder(userId: string, dto: ReorderBlockDto): Promise<ContentBlock[]> {
    this.logger.info('Reordering blocks', {
      userId,
    });

    if (dto.blocks.length === 0) {
      throw new BadRequestException('Blocks array cannot be empty');
    }

    const blockIds = dto.blocks.map((block) => block.id);

    if (new Set(blockIds).size !== blockIds.length) {
      throw new BadRequestException('Duplicate block ids are not allowed');
    }

    if (dto.blocks.some((block) => block.sortOrder < 0)) {
      throw new BadRequestException('sortOrder cannot be negative');
    }

    return this.blockRepository.reorder(userId, dto);
  }

  /**
   * Duplicate a block owned by the authenticated user.
   */
  async duplicate(userId: string, id: string): Promise<ContentBlock> {
    this.logger.info('Duplicating block', {
      userId,
      blockId: id,
    });

    return this.blockRepository.duplicate(
      userId,
      id,
      this.idService.generate(),
    );
  }

  /**
   * Collapse a block owned by the authenticated user.
   */
  async collapse(userId: string, id: string): Promise<ContentBlock> {
    this.logger.info('Collapsing block', {
      userId,
      blockId: id,
    });

    return this.blockRepository.collapse(userId, id);
  }

  /**
   * Expand a block owned by the authenticated user.
   */
  async expand(userId: string, id: string): Promise<ContentBlock> {
    this.logger.info('Expanding block', {
      userId,
      blockId: id,
    });

    return this.blockRepository.expand(userId, id);
  }

  private async isDescendantBlock(
    userId: string,
    blockId: string,
    parentBlockId: string,
  ): Promise<boolean> {
    let currentId: string | null = parentBlockId;
    const visited = new Set<string>();

    while (currentId) {
      if (currentId === blockId) return true;
      if (visited.has(currentId)) {
        throw new BadRequestException('Invalid block hierarchy detected');
      }
      visited.add(currentId);
      const current = await this.blockRepository.findByIdForUser(userId, currentId);
      currentId = current.parentBlockId;
    }

    return false;
  }
}
