import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

import { ContentRepository } from './content.repository';
import { CreateContentDto } from './dto/create-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';

@Injectable()
export class ContentService {
  constructor(
    private readonly contentRepository: ContentRepository,

    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {}

  async create(dto: CreateContentDto) {
    this.logger.info('Creating content');

    return this.contentRepository.create(dto);
  }

  async findAll(query: QueryContentDto) {
    this.logger.info('Fetching content list');

    const { page, limit, search, type, visibility, sortBy, order } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.ContentWhereInput = {};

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

  async findOne(id: string) {
    this.logger.info(`Fetching content ${id}`);

    return this.contentRepository.findById(id);
  }

  async update(id: string, dto: UpdateContentDto) {
    this.logger.info(`Updating content ${id}`);

    await this.contentRepository.findById(id);

    return this.contentRepository.update(id, dto);
  }

  async remove(id: string) {
    this.logger.warn(`Removing content ${id}`);

    await this.contentRepository.findById(id);

    return this.contentRepository.remove(id);
  }
}
