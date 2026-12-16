import { ServiceUnavailableException } from '@nestjs/common';

const ENTITY_KINDS = [
  'PERSON',
  'ORGANIZATION',
  'PROJECT',
  'CONCEPT',
  'LOCATION',
] as const;
type EntityKind = (typeof ENTITY_KINDS)[number];

interface GraphEntity {
  name: string;
  kind: EntityKind;
  key: string;
}

export interface GraphEvidence {
  chunkId: string;
  quote: string;
  subject: GraphEntity;
  relation?: string;
  object?: GraphEntity;
}

interface GraphSource {
  chunkId: string;
  text: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function normalized(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function entity(value: unknown, evidence: string): GraphEntity | undefined {
  const item = record(value);
  if (!item || typeof item.name !== 'string' || typeof item.kind !== 'string')
    return;
  const name = item.name.trim();
  const kind = ENTITY_KINDS.find((candidate) => candidate === item.kind);
  const key = normalized(name);
  if (
    !kind ||
    key.length < 2 ||
    name.length > 100 ||
    !` ${evidence} `.includes(` ${key} `)
  )
    return;
  return { name, kind, key: `${kind}:${key}` };
}

export function parseGraphEvidence(
  output: string,
  sources: GraphSource[],
): GraphEvidence[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      output
        .trim()
        .replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/giu, ''),
    );
  } catch {
    throw new ServiceUnavailableException(
      'The graph provider did not return valid structured evidence.',
    );
  }
  const items = record(parsed)?.observations;
  if (!Array.isArray(items)) {
    throw new ServiceUnavailableException(
      'The graph provider did not return graph observations.',
    );
  }
  const seen = new Set<string>();
  const outputItems: GraphEvidence[] = [];
  for (const value of items.slice(0, 40) as unknown[]) {
    const item = record(value);
    if (
      !item ||
      typeof item.source !== 'string' ||
      typeof item.quote !== 'string'
    )
      continue;
    const source = sources.find((_, index) => item.source === `S${index + 1}`);
    const quote = item.quote.trim();
    if (
      !source ||
      quote.length < 3 ||
      quote.length > 500 ||
      !source.text.includes(quote)
    )
      continue;
    const subject = entity(item.subject, normalized(quote));
    if (!subject) continue;
    const object = entity(item.object, normalized(quote));
    const relation =
      typeof item.relation === 'string' ? normalized(item.relation) : '';
    if (
      (item.object != null || item.relation != null) &&
      (!object ||
        relation.length < 2 ||
        relation.length > 70 ||
        subject.key === object.key)
    )
      continue;
    const key = JSON.stringify([
      source.chunkId,
      subject.key,
      relation,
      object?.key,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    outputItems.push({
      chunkId: source.chunkId,
      quote,
      subject,
      ...(object ? { relation, object } : {}),
    });
  }
  return outputItems;
}
