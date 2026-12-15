import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { workspaceScope } from '../../common/workspace/workspace-context';

import { LoggerService } from '../../common/logger/logger.service';
import { IdService } from '../../common/id';

import { ContentRepository } from './content.repository';
import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

@Injectable()
export class ContentService {
  constructor(
    private readonly contentRepository: ContentRepository,

    private readonly idService: IdService,

    private readonly logger: LoggerService,
  ) {}

  async create(userId: string, dto: CreateContentDto) {
    this.logger.info(`Creating content for user ${userId}`);

    const content = await this.contentRepository.create(
      this.idService.generate(),
      userId,
      dto,
    );

    return content;
  }

  async findAll(userId: string, query: QueryContentDto) {
    this.logger.info(`Fetching content list for user ${userId}`);

    const {
      page,
      limit,
      search,
      type,
      visibility,
      folderId,
      favorite,
      archived,
      sortBy,
      order,
    } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.ContentWhereInput = {
      ...workspaceScope(userId),
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        {
          title: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (type) {
      where.type = type;
    }

    if (visibility) {
      where.visibility = visibility;
    }

    if (folderId) {
      where.folderId = folderId;
    }

    if (favorite !== undefined) {
      where.favorite = favorite;
    }

    if (archived === true) {
      where.archivedAt = {
        not: null,
      };
    }

    if (archived === false) {
      where.archivedAt = null;
    }

    const [data, total] = await Promise.all([
      this.contentRepository.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: order,
        },
      }),
      this.contentRepository.count(where),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findTrash(userId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.contentRepository.findTrash(userId, skip, limit),
      this.contentRepository.countTrash(userId),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async restoreDeleted(userId: string, id: string) {
    this.logger.info(`Restoring deleted content ${id} for user ${userId}`);
    return this.contentRepository.restoreDeleted(userId, id);
  }

  async findOne(userId: string, id: string) {
    this.logger.info(`Fetching content ${id} for user ${userId}`);

    return this.contentRepository.findById(userId, id);
  }

  async update(userId: string, id: string, dto: UpdateContentDto) {
    this.logger.info(`Updating content ${id} for user ${userId}`);

    const content = await this.contentRepository.update(userId, id, dto);

    return content;
  }

  async remove(userId: string, id: string) {
    this.logger.warn(`Soft deleting content ${id} for user ${userId}`);

    const content = await this.contentRepository.remove(userId, id);

    return content;
  }

  async archive(userId: string, id: string) {
    this.logger.info(`Archiving content ${id} for user ${userId}`);

    const content = await this.contentRepository.archive(userId, id);

    return content;
  }

  async restore(userId: string, id: string) {
    this.logger.info(`Restoring content ${id} for user ${userId}`);

    const content = await this.contentRepository.restore(userId, id);

    return content;
  }

  async favorite(userId: string, id: string) {
    this.logger.info(`Toggling favorite for content ${id} for user ${userId}`);

    const content = await this.contentRepository.favorite(userId, id);

    return content;
  }

  async move(userId: string, id: string, folderId: string | null) {
    this.logger.info(
      `Moving content ${id} to folder ${folderId} for user ${userId}`,
    );

    const content = await this.contentRepository.move(userId, id, folderId);

    return content;
  }

  async duplicate(userId: string, id: string) {
    this.logger.info(`Duplicating content ${id} for user ${userId}`);

    const content = await this.contentRepository.duplicate(
      id,
      userId,
      this.idService.generate(),
    );

    return content;
  }
}
