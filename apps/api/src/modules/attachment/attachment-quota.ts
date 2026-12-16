import {
  HttpException,
  HttpStatus,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';

export const DEFAULT_ATTACHMENT_STORAGE_BYTES = 5 * 1024 ** 3;
export const DEFAULT_DOCUMENTS_PER_DAY = 250;

export interface AttachmentQuota {
  maxBytes: number;
  jobsPerDay: number;
}

export function attachmentQuota(config?: ConfigService): AttachmentQuota {
  return {
    maxBytes:
      config?.get<number>('WORKSPACE_ATTACHMENT_MAX_BYTES') ??
      DEFAULT_ATTACHMENT_STORAGE_BYTES,
    jobsPerDay:
      config?.get<number>('WORKSPACE_DOCUMENT_JOBS_PER_DAY') ??
      DEFAULT_DOCUMENTS_PER_DAY,
  };
}

function utcDay(now: Date) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export async function attachmentUsage(
  db: Prisma.TransactionClient,
  workspaceId: string,
  now = new Date(),
) {
  const day = utcDay(now);
  const [usedBytes, jobsUsed] = await Promise.all([
    attachmentStorage(db, workspaceId),
    dailyJobs(db, workspaceId, day),
  ]);
  return {
    usedBytes,
    jobsUsed,
    resetsAt: new Date(day.getTime() + 86_400_000),
  };
}

async function attachmentStorage(
  db: Prisma.TransactionClient,
  workspaceId: string,
) {
  const [storage] = await db.$queryRaw<{ bytes: bigint }[]>`
    SELECT COALESCE(SUM(object.size), 0)::bigint AS bytes
    FROM (
      SELECT key, MAX(size) AS size FROM (
        SELECT attachment."path" AS key, attachment."size"
        FROM "Attachment" attachment
        JOIN "Content" content ON content."id" = attachment."contentId"
        WHERE content."workspaceId" = ${workspaceId}
          AND attachment."storageProvider" = 'CLOUDFLARE_R2'
          AND attachment."quarantineCleanupAt" IS NULL
        UNION ALL
        SELECT file."storageKey", file."size" FROM "ContentVersionFile" file
        JOIN "ContentVersion" version ON version."id" = file."versionId"
        JOIN "Content" content ON content."id" = version."contentId"
        WHERE content."workspaceId" = ${workspaceId}
        UNION ALL
        SELECT "key", "reservedBytes" FROM "ManagedObjectDeletion"
        WHERE "quotaWorkspaceId" = ${workspaceId}
      ) objects GROUP BY key
    ) object
  `;
  return Number(storage.bytes);
}

async function dailyJobs(
  db: Prisma.TransactionClient,
  workspaceId: string,
  day: Date,
) {
  const counter = await db.workspaceDocumentUsage.findUnique({
    where: { workspaceId_day: { workspaceId, day } },
    select: { jobs: true },
  });
  return counter?.jobs ?? 0;
}

export async function reserveDocumentQuota(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  limit: AttachmentQuota,
  newBytes: number,
  jobs = 1,
) {
  await tx.$queryRaw`SELECT "id" FROM "Workspace" WHERE "id" = ${workspaceId} FOR UPDATE`;
  const day = utcDay(new Date());
  if (
    newBytes &&
    (await attachmentStorage(tx, workspaceId)) + newBytes > limit.maxBytes
  ) {
    throw new PayloadTooLargeException(
      'This workspace has reached its attachment storage limit.',
    );
  }
  if ((await dailyJobs(tx, workspaceId, day)) + jobs > limit.jobsPerDay) {
    throw new HttpException(
      'This workspace has reached today’s document processing limit.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  await tx.workspaceDocumentUsage.upsert({
    where: { workspaceId_day: { workspaceId, day } },
    create: { workspaceId, day, jobs },
    update: { jobs: { increment: jobs } },
  });
}
