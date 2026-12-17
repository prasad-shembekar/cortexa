import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrganizationRole, Prisma } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from '../auth/active-account-lock';
import { revokeArchives } from '../auth/personal-archive-retention';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { invitationMailToken } from './invitation-mail';
import { lockActiveOrganization } from './organization-erasure.service';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  async listAudit(userId: string, organizationId: string, cursor?: string) {
    if (
      cursor !== undefined &&
      (typeof cursor !== 'string' || !/^[\da-f-]{36}$/i.test(cursor))
    ) {
      throw new BadRequestException('Invalid audit cursor');
    }
    const pageSize = 30;
    return this.prisma.$transaction(
      async (tx) => {
        const membership = await tx.organizationMember.findUnique({
          where: { organizationId_userId: { organizationId, userId } },
          select: { role: true },
        });
        if (!membership) throw new NotFoundException('Organization not found');
        if (membership.role === OrganizationRole.MEMBER) {
          throw new ForbiddenException(
            'Only organization administrators can view the audit log',
          );
        }
        if (cursor) {
          const event = await tx.auditLog.findFirst({
            where: { id: cursor, organizationId },
            select: { id: true },
          });
          if (!event) throw new NotFoundException('Audit cursor not found');
        }
        const items = await tx.auditLog.findMany({
          where: { organizationId },
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: pageSize + 1,
          select: {
            id: true,
            action: true,
            resourceType: true,
            createdAt: true,
            actor: { select: { displayName: true } },
          },
        });
        const events = items.slice(0, pageSize);
        return {
          events,
          nextCursor:
            items.length > pageSize ? (events.at(-1)?.id ?? null) : null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async create(userId: string, dto: CreateOrganizationDto) {
    const organizationId = randomUUID();
    const workspaceId = randomUUID();
    const baseSlug = this.slugify(dto.name);
    const slug = `${baseSlug}-${organizationId.slice(0, 8)}`;

    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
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

  async rename(
    userId: string,
    organizationId: string,
    name: string,
    workspaceId?: string,
    settings?: { description?: string; makeDefault?: boolean },
  ) {
    const next = name.trim();
    if (next.length < 2)
      throw new BadRequestException(
        'Enter a name with at least two characters.',
      );
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, organizationId);
      const membership = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { role: true },
      });
      if (!membership) throw new NotFoundException('Organization not found.');
      if (membership.role === 'MEMBER') {
        throw new ForbiddenException(
          'Only owners and administrators can change settings.',
        );
      }
      const description = settings?.description?.trim();
      const data = { name: next, description };
      const target = workspaceId
        ? await tx.workspace.updateMany({
            where: { id: workspaceId, organizationId },
            data,
          })
        : await tx.organization.updateMany({
            where: { id: organizationId },
            data,
          });
      if (!target.count)
        throw new NotFoundException('Settings target not found.');
      if (workspaceId && settings?.makeDefault) {
        await tx.workspace.updateMany({
          where: { organizationId, isDefault: true, id: { not: workspaceId } },
          data: { isDefault: false },
        });
        await tx.workspace.updateMany({
          where: { organizationId, id: workspaceId },
          data: { isDefault: true },
        });
      }
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId,
          action: workspaceId ? 'WORKSPACE_RENAMED' : 'ORGANIZATION_RENAMED',
          resourceType: workspaceId ? 'WORKSPACE' : 'ORGANIZATION',
          resourceId: workspaceId ?? organizationId,
          metadata: {
            descriptionUpdated: description !== undefined,
            defaultSelected: settings?.makeDefault === true,
          },
        },
      });
      return { id: workspaceId ?? organizationId, name: next };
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
      await lockActiveOrganization(tx, organizationId);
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
    const actor = await this.requireRole(userId, organizationId, [
      OrganizationRole.OWNER,
      OrganizationRole.ADMIN,
    ]);
    if (dto.role === 'ADMIN' && actor.role !== OrganizationRole.OWNER) {
      throw new ForbiddenException('Only an owner can invite an administrator');
    }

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
      throw new ConflictException(
        'This user is already an organization member',
      );
    }

    const pendingInvitation =
      await this.prisma.organizationInvitation.findFirst({
        where: {
          organizationId,
          email,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
    if (pendingInvitation) {
      throw new ConflictException(
        'A pending invitation already exists for this email',
      );
    }

    const id = randomUUID();
    const mailKey = this.config?.get<string>('INVITATION_MAIL_TOKEN_KEY');
    const rawToken = mailKey
      ? invitationMailToken(id, mailKey)
      : randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const invitation = await this.prisma.$transaction(async (tx) => {
      await lockActiveOrganization(tx, organizationId);
      const created = await tx.organizationInvitation.create({
        data: {
          id,
          organizationId,
          email,
          role: dto.role,
          tokenHash,
          expiresAt,
          invitedById: userId,
          ...(mailKey
            ? { mailStatus: 'QUEUED', mailAvailableAt: new Date() }
            : {}),
        },
        select: {
          id: true,
          email: true,
          role: true,
          expiresAt: true,
          createdAt: true,
          mailStatus: true,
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

    // Keep a one-time manual delivery option available to the inviter.
    return { ...invitation, invitationToken: rawToken };
  }

  async acceptInvitation(userId: string, rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const invitation = await this.prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      include: { organization: { select: { id: true, name: true } } },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundException(
        'Invitation is invalid or no longer available',
      );
    }

    const now = new Date();
    if (invitation.expiresAt <= now) {
      throw new ConflictException('Invitation has expired');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, emailVerifiedAt: true, deletedAt: true },
    });

    if (
      !user ||
      user.deletedAt ||
      user.email.toLowerCase() !== invitation.email
    ) {
      throw new ForbiddenException(
        'Sign in with the email address that received this invitation',
      );
    }
    if (
      this.config?.get<boolean>('REQUIRE_EMAIL_VERIFICATION', false) &&
      !user.emailVerifiedAt
    ) {
      throw new ForbiddenException(
        'Verify your email before accepting this invitation.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      await lockActiveOrganization(tx, invitation.organizationId);
      const existingMembership = await tx.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId,
          },
        },
      });
      if (existingMembership) {
        throw new ConflictException('You are already an organization member');
      }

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

  async listInvitations(userId: string, organizationId: string) {
    await this.requireRole(userId, organizationId, [
      OrganizationRole.OWNER,
      OrganizationRole.ADMIN,
    ]);
    return this.prisma.organizationInvitation.findMany({
      where: {
        organizationId,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        mailStatus: true,
      },
    });
  }

  async revokeInvitation(
    userId: string,
    organizationId: string,
    invitationId: string,
  ) {
    await this.requireRole(userId, organizationId, [
      OrganizationRole.OWNER,
      OrganizationRole.ADMIN,
    ]);
    const result = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.organizationInvitation.updateMany({
        where: {
          id: invitationId,
          organizationId,
          status: 'PENDING',
        },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
      if (revoked.count !== 1) {
        throw new NotFoundException('Pending invitation not found');
      }
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          organizationId,
          action: 'ORGANIZATION_INVITATION_REVOKED',
          resourceType: 'ORGANIZATION_INVITATION',
          resourceId: invitationId,
        },
      });
      return { id: invitationId, revoked: true };
    });
    return result;
  }

  async updateMemberRole(
    actorId: string,
    organizationId: string,
    memberId: string,
    role: 'ADMIN' | 'MEMBER',
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const actor = await tx.organizationMember.findUnique({
          where: {
            organizationId_userId: { organizationId, userId: actorId },
          },
        });
        if (
          !actor ||
          (actor.role !== OrganizationRole.OWNER &&
            actor.role !== OrganizationRole.ADMIN)
        ) {
          throw new ForbiddenException('Insufficient organization permissions');
        }
        if (role === 'ADMIN' && actor.role !== OrganizationRole.OWNER) {
          throw new ForbiddenException(
            'Only an owner can grant administrator access',
          );
        }

        const target = await tx.organizationMember.findFirst({
          where: { id: memberId, organizationId },
        });
        if (!target) {
          throw new NotFoundException('Organization member not found');
        }
        if (target.role === OrganizationRole.OWNER) {
          throw new ConflictException(
            'Owner role cannot be changed through this endpoint',
          );
        }
        if (
          actor.role === OrganizationRole.ADMIN &&
          target.role === OrganizationRole.ADMIN
        ) {
          throw new ForbiddenException(
            'Administrators cannot change another administrator',
          );
        }

        const updated = await tx.organizationMember.update({
          where: { id: memberId },
          data: { role },
          select: {
            id: true,
            role: true,
            user: { select: { id: true, email: true, displayName: true } },
          },
        });
        if (role === 'MEMBER' && target.role === 'ADMIN')
          await revokeArchives(tx, { userId: target.userId, organizationId });
        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            actorId,
            organizationId,
            action: 'ORGANIZATION_MEMBER_ROLE_UPDATED',
            resourceType: 'ORGANIZATION_MEMBER',
            resourceId: memberId,
            metadata: { role },
          },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async transferOwnership(
    actorId: string,
    organizationId: string,
    memberId: string,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const actor = await tx.organizationMember.findUnique({
            where: {
              organizationId_userId: { organizationId, userId: actorId },
            },
          });
          if (actor?.role !== OrganizationRole.OWNER) {
            throw new ForbiddenException(
              'Only an owner can transfer ownership',
            );
          }
          const recipient = await tx.organizationMember.findFirst({
            where: { id: memberId, organizationId, user: { deletedAt: null } },
            select: {
              id: true,
              role: true,
              user: { select: { emailVerifiedAt: true } },
            },
          });
          if (!recipient)
            throw new NotFoundException('Organization member not found');
          if (recipient.role === OrganizationRole.OWNER) {
            throw new ConflictException(
              'Choose a member who is not already an owner',
            );
          }
          if (
            this.config?.get<boolean>('REQUIRE_EMAIL_VERIFICATION', false) &&
            !recipient.user.emailVerifiedAt
          ) {
            throw new ConflictException(
              'The new owner must verify their email first',
            );
          }
          await tx.organizationMember.update({
            where: { id: recipient.id },
            data: { role: 'OWNER' },
          });
          await tx.organizationMember.update({
            where: { id: actor.id },
            data: { role: 'ADMIN' },
          });
          await tx.auditLog.create({
            data: {
              id: randomUUID(),
              actorId,
              organizationId,
              action: 'ORGANIZATION_OWNERSHIP_TRANSFERRED',
              resourceType: 'ORGANIZATION_MEMBER',
              resourceId: recipient.id,
            },
          });
          return {
            ownerMemberId: recipient.id,
            previousOwnerMemberId: actor.id,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Membership changed during transfer. Reload and try again.',
        );
      }
      throw error;
    }
  }

  async removeMember(
    actorId: string,
    organizationId: string,
    memberId: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const actor = await tx.organizationMember.findUnique({
          where: {
            organizationId_userId: { organizationId, userId: actorId },
          },
        });
        if (
          !actor ||
          (actor.role !== OrganizationRole.OWNER &&
            actor.role !== OrganizationRole.ADMIN)
        ) {
          throw new ForbiddenException('Insufficient organization permissions');
        }

        const target = await tx.organizationMember.findFirst({
          where: { id: memberId, organizationId },
        });
        if (!target) {
          throw new NotFoundException('Organization member not found');
        }
        if (
          target.role === OrganizationRole.OWNER &&
          actor.role !== OrganizationRole.OWNER
        ) {
          throw new ForbiddenException('Only an owner can remove an owner');
        }
        if (
          target.role === OrganizationRole.ADMIN &&
          actor.role !== OrganizationRole.OWNER
        ) {
          throw new ForbiddenException(
            'Only an owner can remove an administrator',
          );
        }
        if (target.role === OrganizationRole.OWNER) {
          const ownerCount = await tx.organizationMember.count({
            where: { organizationId, role: OrganizationRole.OWNER },
          });
          if (ownerCount <= 1) {
            throw new ConflictException(
              'An organization must retain at least one owner',
            );
          }
        }

        await tx.organizationMember.delete({ where: { id: memberId } });
        if (target.role === 'ADMIN')
          await revokeArchives(tx, { userId: target.userId, organizationId });
        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            actorId,
            organizationId,
            action: 'ORGANIZATION_MEMBER_REMOVED',
            resourceType: 'ORGANIZATION_MEMBER',
            resourceId: memberId,
          },
        });
        return { id: memberId, removed: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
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
    return (
      value
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'workspace'
    );
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
