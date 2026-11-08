import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { OrganizationService } from './organization.service';

describe('OrganizationService authorization', () => {
  const prisma = {
    organizationMember: {
      findUnique: jest.fn(),
    },
    workspace: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  };

  let service: OrganizationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OrganizationService(prisma as unknown as PrismaService);
  });

  it('does not disclose an organization to a non-member', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    await expect(
      service.listWorkspaces('user-a', 'org-b'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.workspace.findMany).not.toHaveBeenCalled();
  });

  it('prevents a regular member from creating workspaces', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'membership-a',
      role: 'MEMBER',
    });

    await expect(
      service.createWorkspace('user-a', 'org-a', { name: 'Research' }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.workspace.create).not.toHaveBeenCalled();
  });

  it('allows an organization owner to create a workspace', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'membership-a',
      role: 'OWNER',
    });
    prisma.workspace.create.mockResolvedValue({
      id: 'workspace-a',
      organizationId: 'org-a',
      name: 'Research',
    });

    await expect(
      service.createWorkspace('user-a', 'org-a', { name: 'Research' }),
    ).resolves.toMatchObject({ name: 'Research' });

    expect(prisma.workspace.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org-a',
          name: 'Research',
        }),
      }),
    );
  });
});
