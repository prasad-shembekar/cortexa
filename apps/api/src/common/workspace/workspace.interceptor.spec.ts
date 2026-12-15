import { type ExecutionContext, NotFoundException } from '@nestjs/common';
import { defer, firstValueFrom, of } from 'rxjs';
import { PrismaService } from '../../database/prisma/prisma.service';
import { teamWorkspace, workspaceScope } from './workspace-context';
import { WorkspaceInterceptor } from './workspace.interceptor';

describe('WorkspaceInterceptor', () => {
  const findFirst = jest.fn();
  const interceptor = new WorkspaceInterceptor({
    workspace: { findFirst },
  } as unknown as PrismaService);

  function request(id?: string) {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'x-workspace-id': id },
          user: { sub: 'member' },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => findFirst.mockReset());

  it('keeps parallel requests in their own workspace context', async () => {
    findFirst
      .mockResolvedValueOnce({ organizationId: 'org-a' })
      .mockResolvedValueOnce({ organizationId: 'org-b' });
    const handler = {
      handle: () =>
        defer(async () => {
          await Promise.resolve();
          return {
            scope: workspaceScope('member'),
            unrelated: teamWorkspace('another-user'),
          };
        }),
    };
    const results = await Promise.all(
      ['team-a', 'team-b', undefined].map(async (id) =>
        firstValueFrom(await interceptor.intercept(request(id), handler)),
      ),
    );
    expect(results).toMatchObject([
      { scope: { workspaceId: 'team-a' }, unrelated: undefined },
      { scope: { workspaceId: 'team-b' }, unrelated: undefined },
      {
        scope: { userId: 'member', workspace: { ownerUserId: 'member' } },
        unrelated: undefined,
      },
    ]);
  });

  it('rejects workspace selection without current membership', async () => {
    findFirst.mockResolvedValue(null);
    const handle = jest.fn(() => of(null));
    await expect(
      interceptor.intercept(request('team-a'), { handle }),
    ).rejects.toThrow(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'team-a',
        organization: { members: { some: { userId: 'member' } } },
      },
      select: { organizationId: true },
    });
    expect(handle).not.toHaveBeenCalled();
  });
});
