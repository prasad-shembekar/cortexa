import { AsyncLocalStorage } from 'node:async_hooks';

export interface TeamWorkspace {
  id: string;
  organizationId: string;
  userId: string;
}

export const workspaceContext = new AsyncLocalStorage<TeamWorkspace>();

export function teamWorkspace(userId: string): TeamWorkspace | undefined {
  const selected = workspaceContext.getStore();
  return selected?.userId === userId ? selected : undefined;
}

export function workspaceScope(userId: string) {
  const team = teamWorkspace(userId);
  if (team) {
    return {
      workspaceId: team.id,
      workspace: {
        organization: { members: { some: { userId } } },
      },
    };
  }
  return { userId, workspace: { ownerUserId: userId, slug: 'personal' } };
}

export function workspaceSelection(userId: string) {
  const team = teamWorkspace(userId);
  return team
    ? { id: team.id, organization: { members: { some: { userId } } } }
    : { ownerUserId: userId, slug: 'personal' };
}
