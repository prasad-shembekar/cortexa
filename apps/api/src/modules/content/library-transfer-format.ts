import { BadRequestException } from '@nestjs/common';
import { BlockType, ContentType, type Prisma } from '@prisma/client';
import Joi from 'joi';

export const LIBRARY_FORMAT = 'cortexa.workspace.v1';
export const LIBRARY_MAX_BYTES = 10 * 1024 * 1024;
export const LIBRARY_MAX_ROWS = 5000;

type RecordId = { id: string };
export interface LibraryBundle {
  folders: (RecordId & {
    name: string;
    description?: string | null;
    parentFolderId?: string | null;
  })[];
  tags: (RecordId & { name: string; color?: string | null })[];
  contents: (RecordId & {
    title: string;
    description?: string | null;
    folderId?: string | null;
    type: ContentType;
  })[];
  blocks: (RecordId & {
    contentId: string;
    parentBlockId?: string | null;
    type: BlockType;
    sortOrder: number;
    data: Prisma.InputJsonObject;
    collapsed?: boolean;
  })[];
  assignments: { contentId: string; tagId: string }[];
  links: { sourceId: string; targetId: string }[];
}

const id = Joi.string().pattern(/^[A-Za-z0-9_-]{1,128}$/);
const ref = id.allow(null);
const description = Joi.string().allow('', null).max(100_000);
const rows = (fields: Record<string, Joi.Schema>) =>
  Joi.array().items(Joi.object(fields)).max(LIBRARY_MAX_ROWS).default([]);
const schema = Joi.object({
  format: Joi.string()
    .valid(
      LIBRARY_FORMAT,
      'cortexa.personal-workspace.v1',
      'cortexa.team-workspace.v1',
    )
    .required(),
  folders: rows({
    id: id.required(),
    name: Joi.string().trim().min(1).max(200).required(),
    description,
    parentFolderId: ref,
  }),
  tags: rows({
    id: id.required(),
    name: Joi.string().trim().min(1).max(100).required(),
    color: Joi.string().max(100).allow('', null),
  }),
  contents: rows({
    id: id.required(),
    title: Joi.string().trim().min(1).max(500).required(),
    description,
    folderId: ref,
    type: Joi.string()
      .valid(...Object.values(ContentType))
      .required(),
  }),
  blocks: rows({
    id: id.required(),
    contentId: id.required(),
    parentBlockId: ref,
    type: Joi.string()
      .valid(...Object.values(BlockType))
      .required(),
    sortOrder: Joi.number().integer().min(0).max(2147483647).required(),
    data: Joi.object().unknown(true).required(),
    collapsed: Joi.boolean(),
  }),
  assignments: rows({ contentId: id.required(), tagId: id.required() }),
  links: rows({ sourceId: id.required(), targetId: id.required() }),
});

export function parseLibraryBundle(
  bytes: Buffer,
  allowEmpty = false,
): LibraryBundle {
  let input: unknown;
  try {
    input = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new BadRequestException(
      'Choose a valid Cortexa JSON library export.',
    );
  }
  const result = schema.validate(input, {
    stripUnknown: { objects: true },
    convert: true,
  });
  if (result.error) {
    const path = result.error.details[0]?.path?.join('.') ?? '';
    throw new BadRequestException(
      path ? `Invalid library field: ${path}.` : 'Invalid library format.',
    );
  }
  const { folders, tags, contents, blocks, assignments, links } =
    result.value as LibraryBundle;
  const bundle = { folders, tags, contents, blocks, assignments, links };
  if (!allowEmpty && !folders.length && !tags.length && !contents.length) {
    throw new BadRequestException('The file contains no library items.');
  }
  if (
    Object.values(bundle).reduce((total, list) => total + list.length, 0) >
    LIBRARY_MAX_ROWS
  ) {
    throw new BadRequestException('The library exceeds the import row limit.');
  }
  return bundle;
}
