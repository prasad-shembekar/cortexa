import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrganizationRole } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateOrganizationDto) {
    const organizationId = randomUUID();
    const workspaceId = randomUUID();
    const baseSlug = this.slugify(dto.name);
    const slug = `${baseSlug}-${organizationId.slice(0, 8)}`;

    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          id: organizationId,
          name: dto.name.trim(),
          slug,
          members: {
            create: {
              id: randomUUID(),
              userId,
              role: OrganizationRole.OWNER,
            },
          },
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          id: workspaceId,
          organizationId,
          name: 'General',
          slug: 'general',
          isDefault: true,
        },
      });

      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId,
          action: 'ORGANIZATION_CREATED',
          resourceType: 'ORGANIZATION',
          resourceId: organizationId,
        },
      });

      return { ...organization, workspaces: [workspace] };
    });
  }

  async list(userId: string) {
    return this.prisma.organization.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'asc' },
      include: {
        members: {
          where: { userId },
          select: { role: true },
        },
        workspaces: {
          orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        },
      },
    });
  }

  async createWorkspace(
    userId: string,
    organizationId: string,
    dto: CreateWorkspaceDto,
  ) {
    await this.requireRole(userId, organizationId, [
      OrganizationRole.OWNER,
      OrganizationRole.ADMIN,
    ]);

    const id = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          id,
          organizationId,
          name: dto.name.trim(),
          slug: `${this.slugify(dto.name)}-${id.slice(0, 8)}`,
        },
      });
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId,
          action: 'WORKSPACE_CREATED',
          resourceType: 'WORKSPACE',
          resourceId: id,
        },
      });
      return workspace;
    });
  }

  async listWorkspaces(userId: string, organizationId: string) {
    await this.requireMember(userId, organizationId);
    return this.prisma.workspace.findMany({
      where: { organizationId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async listMembers(userId: string, organizationId: string) {
    await this.requireMember(userId, organizationId);
    return this.prisma.organizationMember.findMany({
      where: { organizationId },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: {
          select: { id: true, email: true, displayName: true, avatarUrl: true },
        },
      },
    });
  }

  async invite(
    userId: string,
    organizationId: string,
    dto: CreateInvitationDto,
  ) {
    await this.requireRole(userId, organizationId, [
      OrganizationRole.OWNER,
      OrganizationRole.ADMIN,
    ]);

    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (
      existingUser &&
      (await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: { organizationId, userId: existingUser.id },
        },
      }))
    ) {
      throw new ConflictException('This user is already an organization member');
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const invitation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organizationInvitation.create({
        data: {
          id: randomUUID(),
          organizationId,
          email,
          role: dto.role as OrganizationRole,
          tokenHash,
          expiresAt,
          invitedById: userId,
        },
        select: {
          id: true,
          email: true,
          role: true,
          expiresAt: true,
          createdAt: true,
        },
      });
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId,
          action: 'ORGANIZATION_INVITATION_CREATED',
          resourceType: 'ORGANIZATION_INVITATION',
          resourceId: created.id,
          metadata: { email, role: dto.role },
        },
      });
      return created;
    });

    // The raw token is returned once to the authorized inviter so it can be
    // delivered through a configured mail provider. Only its hash is persisted.
    return { ...invitation, invitationToken: rawToken };
  }

  async acceptInvitation(userId: string, rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const invitation = await this.prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundException('Invitation is invalid or no longer available');
    }

    const now = new Date();
    if (invitation.expiresAt <= now) {
      throw new ConflictException('Invitation has expired');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user || user.email.toLowerCase() !== invitation.email) {
      throw new ForbiddenException(
        'Sign in with the email address that received this invitation',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const consumed = await tx.organizationInvitation.updateMany({
        where: {
          id: invitation.id,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
        data: { status: 'ACCEPTED', acceptedAt: now },
      });

      if (consumed.count !== 1) {
        throw new ConflictException('Invitation has already been used');
      }

      await tx.organizationMember.create({
        data: {
          id: randomUUID(),
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
        },
      });

      await tx.notification.create({
        data: {
          id: randomUUID(),
          userId: invitation.invitedById,
          type: 'ORGANIZATION_INVITATION_ACCEPTED',
          title: 'Your organization invitation was accepted',
          body: user.email,
          resourceType: 'ORGANIZATION',
          resourceId: invitation.organizationId,
        },
      });

      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId: invitation.organizationId,
          action: 'ORGANIZATION_INVITATION_ACCEPTED',
          resourceType: 'ORGANIZATION_MEMBER',
          resourceId: userId,
        },
      });

      return {
        organizationId: invitation.organizationId,
        organizationName: invitation.organization.name,
        role: invitation.role,
      };
    });
  }

  private async requireMember(userId: string, organizationId: string) {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership) {
      throw new NotFoundException('Organization not found');
    }

    return membership;
  }

  private async requireRole(
    userId: string,
    organizationId: string,
    allowedRoles: OrganizationRole[],
  ) {
    const membership = await this.requireMember(userId, organizationId);
    if (!allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient organization permissions');
    }
    return membership;
  }

  private slugify(value: string): string {
    return value
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'workspace';
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
