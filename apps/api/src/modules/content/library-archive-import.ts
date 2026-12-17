import { BadRequestException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import type { AttachmentUpload } from '../attachment/attachment.service';
import {
  LIBRARY_MAX_BYTES,
  LIBRARY_MAX_ROWS,
  parseLibraryBundle,
  type LibraryBundle,
} from './library-transfer-format';

export const LIBRARY_ARCHIVE_UPLOAD_BYTES = 32 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 64 * 1024 * 1024;
const MAX_FILES = 50;
const BLOCK = 512;
const decompress = promisify(gunzip);

type ArchivedUpload = AttachmentUpload & { contentId: string };

function invalid(): never {
  throw new BadRequestException(
    'Choose a valid Cortexa archive within the import limits.',
  );
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return invalid();
  return value as Record<string, unknown>;
}

function parseJson(text: string): Record<string, unknown> {
  try {
    return record(JSON.parse(text));
  } catch {
    return invalid();
  }
}

function historicalAttachments(versions: unknown) {
  const files = new Map<unknown, Record<string, unknown>>();
  if (!Array.isArray(versions)) return files;
  for (const value of versions as unknown[]) {
    const { snapshot, contentId } = record(value);
    const { attachments } = record(snapshot);
    if (!Array.isArray(attachments)) continue;
    for (const entry of attachments as unknown[]) {
      const attachment = record(entry);
      files.set(attachment.id, { ...attachment, contentId });
    }
  }
  return files;
}

function tarEntries(bytes: Buffer) {
  const files = new Map<string, Buffer>();
  for (let start = 0; start + BLOCK <= bytes.length;) {
    const header = bytes.subarray(start, start + BLOCK);
    if (header.every((byte) => byte === 0)) {
      if (
        bytes.length - start < 2 * BLOCK ||
        bytes.subarray(start).some((byte) => byte !== 0)
      )
        return invalid();
      return files;
    }
    const nameField = header.subarray(0, 100);
    const end = nameField.indexOf(0);
    const name = (end < 0 ? nameField : nameField.subarray(0, end)).toString(
      'latin1',
    );
    const sizeText = header.subarray(124, 135).toString('ascii');
    const checksum = Number.parseInt(
      header.subarray(148, 154).toString('ascii'),
      8,
    );
    let expected = 0;
    header.forEach((byte, index) => {
      expected += index >= 148 && index < 156 ? 32 : byte;
    });
    const allowedPath =
      /^(?:organization\.json|(?:workspaces\/[1-9]\d{0,3}\/)?(?:workspace\.json|attachments\.jsonl|files\/[0-9a-f]{64}))$/;
    if (
      !allowedPath.test(name) ||
      files.has(name) ||
      !/^[0-7]{11}$/.test(sizeText) ||
      checksum !== expected ||
      header[156] !== 48 ||
      header.subarray(257, 263).toString('ascii') !== 'ustar\x00' ||
      files.size > 260
    )
      return invalid();
    const size = Number.parseInt(sizeText, 8);
    const data = start + BLOCK;
    start = data + BLOCK * Math.ceil(size / BLOCK);
    if (start > bytes.length) return invalid();
    files.set(name, bytes.subarray(data, data + size));
  }
  return invalid();
}

export async function parseLibraryArchive(bytes: Buffer) {
  if (bytes.length > LIBRARY_ARCHIVE_UPLOAD_BYTES) return invalid();
  const expanded = await decompress(bytes, {
    maxOutputLength: MAX_EXPANDED_BYTES,
  }).catch(invalid);
  const entries = tarEntries(expanded);
  const organization = entries.get('organization.json');
  entries.delete('organization.json');
  let workspaces: { prefix: string; name?: string }[] = [{ prefix: '' }];
  if (organization) {
    if (organization.length > LIBRARY_MAX_BYTES) return invalid();
    const header = parseJson(organization.toString());
    if (
      header.format !== 'cortexa.organization.v1' ||
      !Array.isArray(header.workspaces) ||
      header.workspaces.length === 0 ||
      header.workspaces.length > 100
    )
      return invalid();
    workspaces = header.workspaces.map((value: unknown) => {
      const { directory, name } = record(value);
      if (
        typeof directory !== 'string' ||
        !/^workspaces\/[1-9]\d{0,3}$/.test(directory) ||
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 200
      )
        return invalid();
      return { prefix: directory + '/', name };
    });
  }

  const bundle: LibraryBundle = {
    folders: [],
    tags: [],
    contents: [],
    blocks: [],
    assignments: [],
    links: [],
  };
  const uploads: ArchivedUpload[] = [];
  for (const { prefix, name } of workspaces) {
    const json = entries.get(prefix + 'workspace.json');
    const manifest = entries.get(prefix + 'attachments.jsonl');
    if (
      !json ||
      !manifest ||
      json.length > LIBRARY_MAX_BYTES ||
      manifest.length > LIBRARY_MAX_BYTES
    )
      return invalid();
    entries.delete(prefix + 'workspace.json');
    entries.delete(prefix + 'attachments.jsonl');
    const library = parseLibraryBundle(json, true);
    if (name) {
      const folder = randomUUID();
      library.folders.forEach((entry) => {
        entry.parentFolderId ??= folder;
      });
      library.contents.forEach((entry) => {
        entry.folderId ??= folder;
      });
      bundle.folders.push({ id: folder, name });
    }
    bundle.folders.push(...library.folders);
    bundle.tags.push(...library.tags);
    bundle.contents.push(...library.contents);
    bundle.blocks.push(...library.blocks);
    bundle.assignments.push(...library.assignments);
    bundle.links.push(...library.links);
    const contentIds = new Set(library.contents.map(({ id }) => id));
    const metadata = parseJson(json.toString());
    if (
      !Array.isArray(metadata.attachments) ||
      metadata.attachments.length > LIBRARY_MAX_ROWS
    )
      return invalid();
    const attachments = new Map(
      metadata.attachments.map((value: unknown) => {
        const attachment = record(value);
        return [attachment.id, attachment] as const;
      }),
    );
    if (attachments.size !== metadata.attachments.length) return invalid();
    let historical: ReturnType<typeof historicalAttachments> | undefined;
    for (const line of manifest.toString().split('\n')) {
      if (!line) continue;
      const item = parseJson(line);
      if (item.archivePath === null) continue;
      if (typeof item.id !== 'string' || uploads.length >= MAX_FILES)
        return invalid();
      const path =
        prefix + 'files/' + createHash('sha256').update(item.id).digest('hex');
      if (
        typeof item.archivePath !== 'string' ||
        prefix + item.archivePath !== path
      )
        return invalid();
      const file = entries.get(path);
      entries.delete(path);
      let attachment = attachments.get(item.id);
      if (item.versionOnly === true) {
        if (item.contentId !== undefined) attachment = item;
        else {
          historical ??= historicalAttachments(metadata.versions);
          attachment = historical.get(item.id);
        }
      }
      if (!file?.length || !attachment) return invalid();
      const { contentId, originalFileName, mimeType, size } = attachment;
      if (
        typeof originalFileName !== 'string' ||
        !originalFileName.trim() ||
        originalFileName.length > 255 ||
        /[\\/]/u.test(originalFileName) ||
        Array.from(originalFileName).some((character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127;
        }) ||
        typeof mimeType !== 'string' ||
        typeof contentId !== 'string' ||
        !contentIds.has(contentId) ||
        size !== file.length
      )
        return invalid();
      uploads.push({
        contentId,
        originalname: originalFileName,
        mimetype: mimeType,
        size: file.length,
        buffer: file,
      });
    }
  }
  if (
    entries.size ||
    (Object.values(bundle) as unknown[][]).reduce(
      (sum, rows) => sum + rows.length,
      0,
    ) > LIBRARY_MAX_ROWS ||
    (!bundle.contents.length && !bundle.tags.length && !bundle.folders.length)
  )
    return invalid();
  return { bundle, uploads };
}
