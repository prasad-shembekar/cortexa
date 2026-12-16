import { Injectable, NotFoundException } from '@nestjs/common';
import type { PersonalArchive } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';

import { PrismaService } from '../../database/prisma/prisma.service';
import { lockActiveAccount } from './active-account-lock';

function ticketHash(ticket: string): string {
  return createHash('sha256').update(ticket).digest('hex');
}

@Injectable()
export class PersonalArchiveService {
  constructor(private readonly prisma: PrismaService) {}

  async status(userId: string) {
    return this.view(
      await this.prisma.personalArchive.findUnique({ where: { userId } }),
    );
  }

  async request(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, userId);
      const existing = await tx.personalArchive.findUnique({
        where: { userId },
      });
      const current = this.view(existing);
      if (current.status === 'QUEUED' || current.status === 'READY')
        return current;
      if (existing) await tx.personalArchive.delete({ where: { userId } });
      return this.view(await tx.personalArchive.create({ data: { userId } }));
    });
  }

  async issueTicket(userId: string, sessionId: string) {
    const ticket = randomBytes(32).toString('hex');
    const updated = await this.prisma.personalArchive.updateMany({
      where: {
        userId,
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
          userId: archive.userId,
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
