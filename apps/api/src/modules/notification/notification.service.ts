import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../database/prisma/prisma.service';
import { QueryNotificationsDto } from './dto/query-notifications.dto';

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  private visibleTo(userId: string): Prisma.NotificationWhereInput {
    return {
      userId,
      OR: [
        { workspaceId: null },
        {
          workspace: { organization: { members: { some: { userId } } } },
          content: { deletedAt: null },
        },
      ],
    };
  }

  async list(userId: string, query: QueryNotificationsDto) {
    const where = {
      ...this.visibleTo(userId),
      ...(query.unreadOnly ? { readAt: null } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [data, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          contentId: true,
          workspaceId: true,
          resourceId: true,
          resourceType: true,
          readAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({
        where: { ...this.visibleTo(userId), readAt: null },
      }),
    ]);

    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
        unreadCount,
      },
    };
  }

  async create(input: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    resourceType?: string;
    resourceId?: string;
  }) {
    return this.prisma.notification.create({
      data: { id: randomUUID(), ...input },
    });
  }

  async markRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { ...this.visibleTo(userId), id: notificationId, readAt: null },
      data: { readAt: new Date() },
    });
    return { id: notificationId, read: true };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { ...this.visibleTo(userId), readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }
}
