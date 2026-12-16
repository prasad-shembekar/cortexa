import { BadRequestException } from '@nestjs/common';
import {
  type Attachment,
  type Content,
  type Prisma,
  StorageProvider,
} from '@prisma/client';
import { isManagedObject } from '../attachment/managed-object';
import {
  reserveDocumentQuota,
  type AttachmentQuota,
} from '../attachment/attachment-quota';
import { appendSearchOutboxEvent } from '../search-outbox/search-outbox.writer';

export async function retainVersionFiles(
  tx: Prisma.TransactionClient,
  versionId: string,
  contentId: string,
) {
  const files = await tx.attachment.findMany({
    where: {
      contentId,
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      scanState: 'CLEAN',
      scanDigest: { not: null },
    },
  });
  const retained = files.flatMap((file) =>
    isManagedObject(file) && file.scanDigest
      ? [
          {
            versionId,
            attachmentId: file.id,
            storageKey: file.path,
            fileName: file.originalFileName,
            extension: file.extension,
            mimeType: file.mimeType,
            size: file.size,
            digest: file.scanDigest,
          },
        ]
      : [],
  );
  if (retained.length)
    await tx.contentVersionFile.createMany({ data: retained });
}

export async function scheduleUnreferencedObject(
  tx: Prisma.TransactionClient,
  file: Attachment,
) {
  if (!isManagedObject(file)) return;
  await tx.documentSummary.updateMany({
    where: { contentId: file.contentId },
    data: { answer: null },
  });
  if (file.scanState === 'QUARANTINED') {
    await tx.contentVersionFile.updateMany({
      where: { storageKey: file.path, quarantinedAt: null },
      data: { quarantinedAt: new Date() },
    });
  }
  const retained = await tx.contentVersionFile.findFirst({
    where: { storageKey: file.path, quarantinedAt: null },
    select: { versionId: true },
  });
  if (!retained) {
    await tx.managedObjectDeletion.createMany({
      data: [{ key: file.path }],
      skipDuplicates: true,
    });
  }
}

export function snapshotAttachmentNames(
  value: Prisma.JsonValue | undefined,
): Map<string, string> | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value))
    throw new BadRequestException('Invalid attachment snapshot.');
  const names = new Map<string, string>();
  for (const file of value) {
    if (
      !file ||
      Array.isArray(file) ||
      typeof file !== 'object' ||
      typeof file.id !== 'string' ||
      typeof file.originalFileName !== 'string' ||
      names.has(file.id)
    ) {
      throw new BadRequestException('Invalid attachment snapshot.');
    }
    names.set(file.id, file.originalFileName);
  }
  return names;
}

export async function restoreVersionFiles(
  tx: Prisma.TransactionClient,
  content: Content,
  versionId: string,
  desired: Map<string, string>,
  limit: AttachmentQuota,
) {
  const current = await tx.attachment.findMany({
    where: { contentId: content.id },
  });
  const existingIds = new Set(current.map(({ id }) => id));
  for (const file of current) {
    const name = desired.get(file.id);
    if (name === undefined) {
      const deleted = await tx.attachment.delete({ where: { id: file.id } });
      await scheduleUnreferencedObject(tx, deleted);
      await appendSearchOutboxEvent(tx, {
        entityType: 'ATTACHMENT',
        entityId: file.id,
        userId: content.userId,
        operation: 'DELETE',
      });
    } else if (name !== file.originalFileName) {
      await tx.attachment.update({
        where: { id: file.id },
        data: { originalFileName: name },
      });
      await appendSearchOutboxEvent(tx, {
        entityType: 'ATTACHMENT',
        entityId: file.id,
        userId: content.userId,
        operation: 'UPSERT',
      });
    }
  }

  const retained = await tx.contentVersionFile.findMany({
    where: {
      versionId,
      quarantinedAt: null,
      version: { contentId: content.id },
    },
  });
  const toRestore = retained.filter(
    (file) =>
      desired.has(file.attachmentId) && !existingIds.has(file.attachmentId),
  );
  if (toRestore.length) {
    await reserveDocumentQuota(
      tx,
      content.workspaceId,
      limit,
      0,
      toRestore.length,
    );
  }
  for (const file of toRestore) {
    const attachment = {
      id: file.attachmentId,
      contentId: content.id,
      storageProvider: StorageProvider.CLOUDFLARE_R2,
      path: file.storageKey,
      originalFileName: file.fileName,
      extension: file.extension,
      mimeType: file.mimeType,
      size: file.size,
      checksum: file.digest,
      restoredDigest: file.digest,
    };
    if (!isManagedObject(attachment))
      throw new BadRequestException('Invalid version file reference.');
    await tx.attachment.create({ data: attachment });
    await tx.documentProcessingOutboxEvent.create({
      data: { attachmentId: file.attachmentId, userId: content.userId },
    });
    await appendSearchOutboxEvent(tx, {
      entityType: 'ATTACHMENT',
      entityId: file.attachmentId,
      userId: content.userId,
      operation: 'UPSERT',
    });
  }
}
