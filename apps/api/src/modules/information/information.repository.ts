import { Injectable } from '@nestjs/common';
import { Information, Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateInformationDto } from './dto/create-information.dto';
import { UpdateInformationDto } from './dto/update-information.dto';

@Injectable()
export class InformationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(createInformationDto: CreateInformationDto): Promise<Information> {
    return this.prisma.information.create({
      data: createInformationDto,
    });
  }

  findById(id: string): Promise<Information | null> {
    return this.prisma.information.findUnique({
      where: { id },
    });
  }

  findMany(args: Prisma.InformationFindManyArgs): Promise<Information[]> {
    return this.prisma.information.findMany(args);
  }

  count(where: Prisma.InformationWhereInput): Promise<number> {
    return this.prisma.information.count({
      where,
    });
  }

  update(
    id: string,
    updateInformationDto: UpdateInformationDto,
  ): Promise<Information> {
    return this.prisma.information.update({
      where: { id },
      data: updateInformationDto,
    });
  }

  remove(id: string): Promise<Information> {
    return this.prisma.information.delete({
      where: { id },
    });
  }
}
