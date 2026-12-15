import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';

import { PrismaService } from '../../database/prisma/prisma.service';
import { workspaceContext } from './workspace-context';

@Injectable()
export class WorkspaceInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  async intercept(context: ExecutionContext, next: CallHandler<unknown>) {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: { sub: string } }>();
    const id = request.headers['x-workspace-id'];
    const userId = request.user?.sub;
    if (id === undefined || !userId) return next.handle();
    if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id)) {
      throw new BadRequestException('Invalid workspace selection');
    }

    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id,
        organization: { members: { some: { userId } } },
      },
      select: { organizationId: true },
    });
    if (!workspace?.organizationId) {
      throw new NotFoundException('Workspace not found');
    }
    const active = { id, userId, organizationId: workspace.organizationId };
    return new Observable((subscriber) =>
      workspaceContext.run(active, () => next.handle().subscribe(subscriber)),
    );
  }
}
