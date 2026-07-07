import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

import { InformationRepository } from './information.repository';
import { CreateInformationDto } from './dto/create-information.dto';
import { QueryInformationDto } from './dto/query-information.dto';
import { UpdateInformationDto } from './dto/update-information.dto';

@Injectable()
export class InformationService {
  constructor(
    private readonly informationRepository: InformationRepository,

    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {}

  async create(createInformationDto: CreateInformationDto) {
    this.logger.info('Creating information');

    return this.informationRepository.create(createInformationDto);
  }

  async findAll(query: QueryInformationDto) {
    this.logger.info('Fetching information list');

    const { page, limit, search, type, status, sortBy, order } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.InformationWhereInput = {};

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
        {
          content: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (type) {
      where.type = type;
    }

    if (status) {
      where.status = status;
    }

    const [data, total] = await Promise.all([
      this.informationRepository.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: order,
        },
      }),
      this.informationRepository.count(where),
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
    this.logger.info(`Fetching information ${id}`);

    return this.ensureExists(id);
  }

  async update(id: string, updateInformationDto: UpdateInformationDto) {
    this.logger.info(`Updating information ${id}`);

    await this.ensureExists(id);

    return this.informationRepository.update(id, updateInformationDto);
  }

  async remove(id: string) {
    this.logger.warn(`Removing information ${id}`);

    await this.ensureExists(id);

    return this.informationRepository.remove(id);
  }

  private async ensureExists(id: string) {
    const information = await this.informationRepository.findById(id);

    if (!information) {
      throw new NotFoundException(`Information with id '${id}' not found`);
    }

    return information;
  }
}
