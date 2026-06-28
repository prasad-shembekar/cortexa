import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateInformationDto } from './dto/create-information.dto';
import { UpdateInformationDto } from './dto/update-information.dto';
import { QueryInformationDto } from './dto/query-information.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class InformationService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createInformationDto: CreateInformationDto) {
    return this.prisma.information.create({
      data: createInformationDto,
    });
  }

  async findAll(query: QueryInformationDto) {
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
      this.prisma.information.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [sortBy]: order,
        },
      }),
      this.prisma.information.count({
        where,
      }),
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
    const information = await this.prisma.information.findUnique({
      where: { id },
    });

    if (!information) {
      throw new NotFoundException(`Information with id '${id}' not found`);
    }

    return information;
  }

  async update(id: string, updateInformationDto: UpdateInformationDto) {
    await this.findOne(id);

    return this.prisma.information.update({
      where: { id },
      data: updateInformationDto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.information.delete({
      where: { id },
    });
  }
}
