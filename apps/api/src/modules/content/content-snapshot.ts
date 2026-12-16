import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BlockType, type Content, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { workspaceScope } from '../../common/workspace/workspace-context';
import { retainVersionFiles } from './version-files';

export async function lockVersionedContent(
  tx: Prisma.TransactionClient,
  userId: string,
  contentId: string,
): Promise<Content> {
  const scope = { id: contentId, ...workspaceScope(userId), deletedAt: null };
  const accessible = await tx.content.findFirst({
    where: scope,
    select: { id: true },
  });
  if (!accessible) throw new NotFoundException('Content not found');
  await tx.$queryRaw`SELECT "id" FROM "Content" WHERE "id" = ${contentId} FOR UPDATE`;
  const content = await tx.content.findFirst({ where: scope });
  if (!content) throw new NotFoundException('Content not found');
  return content;
}

export async function captureContentVersion(
  tx: Prisma.TransactionClient,
  content: Content,
  actorId: string,
): Promise<void> {
  const contentId = content.id;
  const latest = await tx.contentVersion.findFirst({
    where: { contentId },
    orderBy: { versionNumber: 'desc' },
    select: { versionNumber: true },
  });
  const { blocks, attachments } = await readSnapshotCollections(tx, contentId);
  const versionId = randomUUID();
  await tx.contentVersion.create({
    data: {
      id: versionId,
      contentId,
      versionNumber: (latest?.versionNumber ?? 0) + 1,
      createdById: actorId,
      snapshot: {
        format: 2,
        title: content.title,
        description: content.description,
        type: content.type,
        visibility: content.visibility,
        folderId: content.folderId,
        blocks,
        attachments,
      },
    },
  });
  await retainVersionFiles(tx, versionId, contentId);
}

export async function readSnapshotCollections(
  tx: Prisma.TransactionClient,
  contentId: string,
) {
  const blocks = await tx.contentBlock.findMany({
    where: { contentId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      parentBlockId: true,
      type: true,
      sortOrder: true,
      data: true,
      collapsed: true,
    },
  });
  const attachments = await tx.attachment.findMany({
    where: { contentId },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      originalFileName: true,
      mimeType: true,
      size: true,
      scanState: true,
    },
  });
  return { blocks, attachments };
}

type ComparisonRow = {
  id: string;
  before: string | null;
  current: string | null;
};

function indexedItems(value: Prisma.JsonValue | undefined) {
  const map = new Map<string, Prisma.JsonObject>();
  if (!Array.isArray(value)) return map;
  for (const item of value) {
    if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof item.id === 'string'
    ) {
      map.set(item.id, item);
    }
  }
  return map;
}

function describe(item?: Prisma.JsonObject): string | null {
  if (!item) return null;
  const label = (value: Prisma.JsonValue | undefined) =>
    typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : 'Unknown';
  if (typeof item.originalFileName === 'string') {
    return `${item.originalFileName} · ${label(item.mimeType)} · ${label(item.size)} bytes · ${label(item.scanState)}`;
  }
  return `${label(item.type)} · position ${label(item.sortOrder)}${item.parentBlockId ? ' · nested' : ''}${item.collapsed ? ' · collapsed' : ''} · ${JSON.stringify(item.data ?? null).slice(0, 300)}`;
}

function comparisonValue(item?: Prisma.JsonObject): string {
  if (!item) return '';
  return JSON.stringify([
    item.type,
    item.parentBlockId,
    item.sortOrder,
    item.collapsed,
    item.data,
    item.originalFileName,
    item.mimeType,
    item.size,
    item.scanState,
  ]);
}

export function compareVersionItems(
  before: Prisma.JsonValue | undefined,
  current: Prisma.JsonValue,
) {
  if (!Array.isArray(before)) return null;
  const old = indexedItems(before),
    now = indexedItems(current);
  const changes: ComparisonRow[] = [];
  let total = 0;
  for (const id of new Set([...old.keys(), ...now.keys()])) {
    const previous = old.get(id),
      latest = now.get(id);
    if (comparisonValue(previous) === comparisonValue(latest)) continue;
    total++;
    if (changes.length < 100)
      changes.push({
        id,
        before: describe(previous),
        current: describe(latest),
      });
  }
  return { total, changes };
}

export function snapshotBlocks(
  contentId: string,
  value: Prisma.JsonValue | undefined,
): Prisma.ContentBlockCreateManyInput[] | undefined {
  if (value === undefined) return undefined;
  const invalid = () =>
    new BadRequestException('The stored block snapshot is invalid.');
  if (!Array.isArray(value)) throw invalid();
  const rows = value.map((item): Prisma.ContentBlockCreateManyInput => {
    if (
      !item ||
      Array.isArray(item) ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      (item.parentBlockId !== null && typeof item.parentBlockId !== 'string') ||
      typeof item.type !== 'string' ||
      !Object.values(BlockType).includes(item.type as BlockType) ||
      typeof item.sortOrder !== 'number' ||
      !Number.isInteger(item.sortOrder) ||
      item.data === undefined ||
      typeof item.collapsed !== 'boolean'
    )
      throw invalid();
    return {
      id: item.id,
      contentId,
      parentBlockId: item.parentBlockId,
      type: item.type as BlockType,
      sortOrder: item.sortOrder,
      data: item.data === null ? Prisma.JsonNull : item.data,
      collapsed: item.collapsed,
    };
  });
  const nodes = new Map(
    rows.map(({ id, parentBlockId }) => [id, parentBlockId]),
  );
  if (nodes.size !== rows.length) throw invalid();
  const checked = new Set<string>();
  for (const id of nodes.keys()) {
    let current: string | null | undefined = id;
    const visited = new Set<string>();
    while (current && !checked.has(current)) {
      if (visited.has(current) || !nodes.has(current)) throw invalid();
      visited.add(current);
      current = nodes.get(current);
    }
    for (const visitedId of visited) checked.add(visitedId);
  }
  return rows;
}
