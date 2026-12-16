import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { WorkspaceApiScope } from '@prisma/client';
import type { Request } from 'express';
import {
  WorkspaceApiKeyService,
  type DeveloperIdentity,
} from './workspace-api-key.service';

const REQUIRED_SCOPE = Symbol('workspace-api-scope');

export const RequireWorkspaceScope = (scope: WorkspaceApiScope) =>
  SetMetadata(REQUIRED_SCOPE, scope);

interface DeveloperRequest extends Request {
  developerIdentity?: DeveloperIdentity;
}

export const ApiKeyActor = createParamDecorator(
  (_input: unknown, context: ExecutionContext) => {
    const actor = context
      .switchToHttp()
      .getRequest<DeveloperRequest>().developerIdentity;
    if (!actor)
      throw new ForbiddenException('Workspace API identity is unavailable.');
    return actor;
  },
);

@Injectable()
export class WorkspaceApiKeyGuard implements CanActivate {
  constructor(
    private readonly keys: WorkspaceApiKeyService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const scope = this.reflector.get<WorkspaceApiScope | undefined>(
      REQUIRED_SCOPE,
      context.getHandler(),
    );
    if (!scope)
      throw new ForbiddenException(
        'This route does not accept workspace API keys.',
      );
    const request = context.switchToHttp().getRequest<DeveloperRequest>();
    request.developerIdentity = await this.keys.authenticate(
      request.headers['x-api-key'],
      scope,
    );
    return true;
  }
}
