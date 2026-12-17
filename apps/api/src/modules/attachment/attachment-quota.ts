import {
  HttpException,
  HttpStatus,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';
import {
  billingPrices,
  organizationPlan,
  PLAN_LIMITS,
} from '../billing/billing-entitlements';

export const DEFAULT_ATTACHMENT_STORAGE_BYTES = 5 * 1024 ** 3;
export const DEFAULT_DOCUMENTS_PER_DAY = 250;

export interface AttachmentQuota {
  maxBytes: number;
  jobsPerDay: number;
  prices?: ReturnType<typeof billingPrices>;
}

export function attachmentQuota(config?: ConfigService): AttachmentQuota {
  const prices = billingPrices(config);
  return {
    maxBytes:
      config?.get<number>('WORKSPACE_ATTACHMENT_MAX_BYTES') ??
      DEFAULT_ATTACHMENT_STORAGE_BYTES,
    jobsPerDay:
      config?.get<number>('WORKSPACE_DOCUMENT_JOBS_PER_DAY') ??
      DEFAULT_DOCUMENTS_PER_DAY,
    ...(prices.PRO ? { prices } : {}),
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
  organizationId: string | null = null,
) {
  const day = utcDay(now);
  const [usedBytes, jobsUsed] = await Promise.all([
    attachmentStorage(db, workspaceId, organizationId),
    dailyJobs(db, workspaceId, day, organizationId),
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
  organizationId: string | null,
) {
  const scopes = organizationId
    ? Prisma.sql`SELECT "id" FROM "Workspace" WHERE "organizationId" = ${organizationId}`
    : Prisma.sql`SELECT ${workspaceId}::text`;
  const [storage] = await db.$queryRaw<{ bytes: bigint }[]>`
    SELECT COALESCE(SUM(object.size), 0)::bigint AS bytes
    FROM (
      SELECT key, MAX(size) AS size FROM (
        SELECT attachment."path" AS key, attachment."size"
        FROM "Attachment" attachment
        JOIN "Content" content ON content."id" = attachment."contentId"
        WHERE content."workspaceId" IN (${scopes})
          AND attachment."storageProvider" = 'CLOUDFLARE_R2'
          AND attachment."quarantineCleanupAt" IS NULL
        UNION ALL
        SELECT file."storageKey", file."size" FROM "ContentVersionFile" file
        JOIN "ContentVersion" version ON version."id" = file."versionId"
        JOIN "Content" content ON content."id" = version."contentId"
        WHERE content."workspaceId" IN (${scopes})
        UNION ALL
        SELECT "key", "reservedBytes" FROM "ManagedObjectDeletion"
        WHERE "quotaWorkspaceId" IN (${scopes})
      ) objects GROUP BY key
    ) object
  `;
  return Number(storage.bytes);
}

async function dailyJobs(
  db: Prisma.TransactionClient,
  workspaceId: string,
  day: Date,
  organizationId: string | null,
) {
  if (organizationId) {
    const totals = await db.workspaceDocumentUsage.aggregate({
      where: { day, workspace: { organizationId } },
      _sum: { jobs: true },
    });
    return totals._sum.jobs ?? 0;
  }
  const counter = await db.workspaceDocumentUsage.findUnique({
    where: { workspaceId_day: { workspaceId, day } },
    select: { jobs: true },
  });
  return counter?.jobs ?? 0;
}

export async function effectiveAttachmentQuota(
  db: Prisma.TransactionClient,
  organizationId: string | null,
  limit: AttachmentQuota,
) {
  const plan = await organizationPlan(db, organizationId, limit.prices);
  const limits = plan === 'FREE' ? limit : PLAN_LIMITS[plan];
  return { maxBytes: limits.maxBytes, jobsPerDay: limits.jobsPerDay };
}

export async function reserveDocumentQuota(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  limit: AttachmentQuota,
  newBytes: number,
  jobs = 1,
) {
  const workspace = await tx.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { organizationId: true },
  });
  const { organizationId } = workspace;
  if (organizationId) {
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT "id" FROM "Workspace" WHERE "id" = ${workspaceId} FOR UPDATE`;
  }
  const limits = await effectiveAttachmentQuota(tx, organizationId, limit);
  const day = utcDay(new Date());
  if (
    newBytes &&
    (await attachmentStorage(tx, workspaceId, organizationId)) + newBytes >
      limits.maxBytes
  ) {
    throw new PayloadTooLargeException(
      'This workspace has reached its attachment storage limit.',
    );
  }
  if (
    (await dailyJobs(tx, workspaceId, day, organizationId)) + jobs >
    limits.jobsPerDay
  ) {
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
