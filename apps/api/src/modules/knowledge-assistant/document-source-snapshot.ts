import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { lockVersionedContent } from '../content/content-snapshot';
import type { SearchRepository } from '../search/search.repository';
import { MAX_SOURCES } from './knowledge-assistant.service';

export async function documentSourceSnapshot(
  tx: Prisma.TransactionClient,
  search: SearchRepository,
  userId: string,
  contentId: string,
) {
  const content = await lockVersionedContent(tx, userId, contentId);
  await tx.$queryRaw`
    SELECT "id" FROM "Attachment"
    WHERE "contentId" = ${contentId}
    ORDER BY "id" FOR SHARE
  `;
  const sources = await search.loadSummarySources(
    userId,
    contentId,
    MAX_SOURCES,
    tx,
  );
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([content.updatedAt, sources]))
    .digest('hex');
  return { sources, fingerprint };
}
