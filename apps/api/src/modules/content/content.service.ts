import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

import { ContentRepository } from './content.repository';
import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

import { IdService } from '../../common/id';

@Injectable()
export class ContentService {
  constructor(
    private readonly contentRepository: ContentRepository,

    private readonly idService: IdService,

    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {}

  async create(userId: string, dto: CreateContentDto) {
    this.logger.info(`Creating content for user ${userId}`);

    return this.contentRepository.create(
      this.idService.generate(),
      userId,
      dto,
    );
  }

  async findAll(userId: string, query: QueryContentDto) {
    this.logger.info(`Fetching content list for user ${userId}`);

    const { page, limit, search, type, visibility, sortBy, order } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.ContentWhereInput = {
      userId,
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

  async findOne(userId: string, id: string) {
    this.logger.info(`Fetching content ${id} for user ${userId}`);

    return this.contentRepository.findById(userId, id);
  }

  async update(userId: string, id: string, dto: UpdateContentDto) {
    this.logger.info(`Updating content ${id} for user ${userId}`);

    return this.contentRepository.update(userId, id, dto);
  }

  async remove(userId: string, id: string) {
    this.logger.warn(`Removing content ${id} for user ${userId}`);

    return this.contentRepository.remove(userId, id);
  }
}
