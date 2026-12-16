import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { OrganizationService } from './organization.service';

type OrganizationPrismaMock = {
  organizationMember: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  workspace: {
    create: jest.Mock;
    findMany: jest.Mock;
  };
  user: {
    findUnique: jest.Mock;
  };
  organizationInvitation: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    updateMany: jest.Mock;
  };
  auditLog: { create: jest.Mock };
  $transaction: jest.Mock;
  $queryRaw: jest.Mock;
};

type InvitationCreateData = {
  id: string;
  email: string;
  role: string;
  expiresAt: Date;
  tokenHash: string;
};

describe('OrganizationService authorization', () => {
  const prisma: OrganizationPrismaMock = {
    organizationMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    workspace: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    organizationInvitation: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    auditLog: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ name: 'Organization' }]),
    $transaction: jest.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback(prisma as unknown),
    ),
  };

  let service: OrganizationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OrganizationService(prisma as unknown as PrismaService);
  });

  it('does not disclose an organization to a non-member', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    await expect(service.listWorkspaces('user-a', 'org-b')).rejects.toThrow(
      NotFoundException,
    );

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

  it('stores only a hash of a newly issued invitation token', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'membership-a',
      role: 'OWNER',
    });
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.organizationInvitation.create.mockImplementation(
      ({ data }: { data: InvitationCreateData }) => ({
        id: data.id,
        email: data.email,
        role: data.role,
        expiresAt: data.expiresAt,
        createdAt: new Date(),
        tokenHash: data.tokenHash,
      }),
    );

    const result = await service.invite('user-a', 'org-a', {
      email: 'New.Member@Example.com',
      role: 'MEMBER',
    });

    expect(result.email).toBe('new.member@example.com');
    expect(result.invitationToken).toHaveLength(64);
    const invitationCreateCalls = prisma.organizationInvitation.create.mock
      .calls as unknown as Array<
      [{ data: { email: string; tokenHash: string } }]
    >;
    expect(invitationCreateCalls[0]?.[0].data.email).toBe(
      'new.member@example.com',
    );
    expect(invitationCreateCalls[0]?.[0].data.tokenHash).not.toBe(
      result.invitationToken,
    );
  });

  it('does not allow administrators to invite another administrator', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'admin-membership',
      role: 'ADMIN',
    });

    await expect(
      service.invite('admin-user', 'org-a', {
        email: 'new.admin@example.com',
        role: 'ADMIN',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.organizationInvitation.create).not.toHaveBeenCalled();
  });

  it('binds invitation acceptance to the invited email address', async () => {
    prisma.organizationInvitation.findUnique.mockResolvedValue({
      id: 'invite-a',
      organizationId: 'org-a',
      email: 'invited@example.com',
      role: 'MEMBER',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
      organization: { id: 'org-a', name: 'Example' },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-a',
      email: 'different@example.com',
    });

    await expect(
      service.acceptInvitation('user-a', 'a'.repeat(64)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents removal of the last organization owner', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'owner-membership',
      role: 'OWNER',
    });
    prisma.organizationMember.findFirst.mockResolvedValue({
      id: 'owner-membership',
      role: 'OWNER',
    });
    prisma.organizationMember.count.mockResolvedValue(1);

    await expect(
      service.removeMember('owner-user', 'org-a', 'owner-membership'),
    ).rejects.toThrow('An organization must retain at least one owner');

    expect(prisma.organizationMember.delete).not.toHaveBeenCalled();
  });

  it('does not allow an administrator to promote another member to admin', async () => {
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: 'admin-membership',
      role: 'ADMIN',
    });

    await expect(
      service.updateMemberRole('admin-user', 'org-a', 'member-a', 'ADMIN'),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.organizationMember.update).not.toHaveBeenCalled();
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

    const workspaceCreateCalls = prisma.workspace.create.mock
      .calls as unknown as Array<
      [{ data: { organizationId: string; name: string } }]
    >;
    expect(workspaceCreateCalls[0]?.[0].data).toMatchObject({
      organizationId: 'org-a',
      name: 'Research',
    });
  });
});
