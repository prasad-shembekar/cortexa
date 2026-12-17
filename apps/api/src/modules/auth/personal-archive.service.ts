import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PersonalArchive } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { lockArchiveOwner, requireArchiveAdmin } from './archive-authorization';

function ticketHash(ticket: string): string {
  return createHash('sha256').update(ticket).digest('hex');
}

@Injectable()
export class PersonalArchiveService {
  constructor(private readonly prisma: PrismaService) {}

  async status(userId: string, organizationId: string | null = null) {
    if (organizationId)
      await requireArchiveAdmin(this.prisma, userId, organizationId);
    return this.view(
      await this.prisma.personalArchive.findFirst({
        where: { userId, organizationId },
      }),
    );
  }

  async request(userId: string, organizationId: string | null = null) {
    return this.prisma.$transaction(async (tx) => {
      await lockArchiveOwner(tx, userId, organizationId);
      const existing = await tx.personalArchive.findFirst({
        where: { userId, organizationId },
      });
      const current = this.view(existing);
      if (current.status === 'QUEUED' || current.status === 'READY')
        return current;
      if (
        organizationId &&
        (await tx.personalArchive.count({
          where: {
            organizationId,
            failedAt: null,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
        })) >= 3
      ) {
        throw new ConflictException(
          'This organization already has three active archives.',
        );
      }
      if (existing)
        await tx.personalArchive.delete({ where: { id: existing.id } });
      const archive = await tx.personalArchive.create({
        data: {
          id: organizationId ? randomUUID() : `personal:${userId}`,
          userId,
          organizationId,
        },
      });
      if (organizationId)
        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            actorId: userId,
            organizationId,
            action: 'ORGANIZATION_ARCHIVE_REQUESTED',
            resourceType: 'ORGANIZATION_ARCHIVE',
            resourceId: archive.id,
          },
        });
      return this.view(archive);
    });
  }

  async issueTicket(
    userId: string,
    sessionId: string,
    organizationId: string | null = null,
  ) {
    const ticket = randomBytes(32).toString('hex');
    await this.prisma.$transaction(async (tx) => {
      await lockArchiveOwner(tx, userId, organizationId);
      const updated = await tx.personalArchive.updateMany({
        where: {
          userId,
          organizationId,
          objectKey: { not: null },
          expiresAt: { gt: new Date() },
        },
        data: {
          ticketHash: ticketHash(ticket),
          ticketExpiresAt: new Date(Date.now() + 60_000),
          ticketSessionId: sessionId,
        },
      });
      if (!updated.count)
        throw new NotFoundException('The archive is unavailable.');
    });
    return { ticket };
  }

  async consumeTicket(ticket: string): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const hash = ticketHash(ticket);
      const archive = await tx.personalArchive.findUnique({
        where: { ticketHash: hash },
      });
      const invalid = () =>
        new NotFoundException('The archive is unavailable.');
      if (!archive?.objectKey || !archive.ticketSessionId) throw invalid();
      try {
        await lockArchiveOwner(tx, archive.userId, archive.organizationId);
      } catch (error) {
        if (
          error instanceof NotFoundException ||
          error instanceof ForbiddenException
        )
          throw invalid();
        throw error;
      }
      const now = new Date();
      const [session] = await tx.$queryRaw<{ id: string }[]>`
        SELECT session."id" FROM "AuthSession" AS session
        JOIN "User" AS account ON account."id" = session."userId"
        WHERE session."id" = ${archive.ticketSessionId}
          AND session."userId" = ${archive.userId}
          AND session."revokedAt" IS NULL AND session."expiresAt" > ${now}
          AND account."deletedAt" IS NULL
        FOR UPDATE OF session
      `;
      if (!session) throw invalid();
      const consumed = await tx.personalArchive.updateMany({
        where: {
          id: archive.id,
          ticketHash: hash,
          ticketExpiresAt: { gt: now },
          expiresAt: { gt: now },
        },
        data: {
          ticketHash: null,
          ticketExpiresAt: null,
          ticketSessionId: null,
        },
      });
      if (!consumed.count) throw invalid();
      return archive.objectKey;
    });
  }

  private view(archive: PersonalArchive | null) {
    if (!archive) return { status: 'NONE' as const };
    if (archive.expiresAt && archive.expiresAt <= new Date())
      return { status: 'EXPIRED' as const };
    if (archive.objectKey)
      return { status: 'READY' as const, expiresAt: archive.expiresAt };
    if (archive.failedAt) return { status: 'FAILED' as const };
    return { status: 'QUEUED' as const };
  }
}
