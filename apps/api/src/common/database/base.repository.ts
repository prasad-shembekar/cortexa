import { NotFoundException } from '@nestjs/common';

export abstract class BaseRepository {
  protected throwIfNotFound<T>(
    entity: T | null,
    message = 'Resource not found',
  ): T {
    if (!entity) {
      throw new NotFoundException(message);
    }

    return entity;
  }

  protected getPagination(page: number, limit: number) {
    return {
      skip: (page - 1) * limit,
      take: limit,
    };
  }

  protected getTotalPages(total: number, limit: number) {
    return Math.ceil(total / limit);
  }
}
