import { Injectable } from '@nestjs/common';

import { BaseRepository } from '../../common/database/base.repository';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class UserRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    return this.throwIfNotFound(user, `User '${id}' not found`);
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: {
        email,
      },
    });
  }

  async existsByEmail(email: string) {
    const count = await this.prisma.user.count({
      where: {
        email,
      },
    });

    return count > 0;
  }

  async create(data: {
    email: string;
    displayName: string;
    passwordHash: string;
  }) {
    return this.prisma.user.create({
      data: {
        id: crypto.randomUUID(),
        email: data.email,
        passwordHash: data.passwordHash,
        displayName: data.displayName,
      },
    });
  }
}
