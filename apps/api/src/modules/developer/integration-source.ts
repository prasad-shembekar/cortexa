import { createHash } from 'node:crypto';

export type IntegrationProvider = 'GITHUB' | 'NOTION';
export type IntegrationFailure =
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INVALID_CONTENT'
  | 'PROVIDER_UNAVAILABLE';
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_DOCUMENT_BYTES = 64 * 1024;

export class IntegrationSourceError extends Error {
  constructor(public readonly code: IntegrationFailure) {
    super(code);
  }
}

function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function integrationTarget(provider: IntegrationProvider, raw: string) {
  const input = raw.trim();
  if (provider === 'GITHUB') {
    if (!/^[a-z\d-]{1,39}\/[a-z\d_.-]{1,100}$/iu.test(input)) return null;
    const [, repo] = input.split('/');
    if (repo === '.' || repo === '..' || repo.toLowerCase().endsWith('.git'))
      return null;
    return input.toLowerCase();
  }
  if (
    !/^(?:[a-f\d]{32}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/iu.test(input)
  )
    return null;
  const compact = input.replaceAll('-', '').toLowerCase();
  return [
    compact.slice(0, 8),
    compact.slice(8, 12),
    compact.slice(12, 16),
    compact.slice(16, 20),
    compact.slice(20),
  ].join('-');
}

async function boundedJson(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new IntegrationSourceError('INVALID_CONTENT');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_RESPONSE_BYTES)
        throw new IntegrationSourceError('INVALID_CONTENT');
      chunks.push(value);
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(
      Buffer.concat(chunks),
    );
    return record(JSON.parse(decoded));
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error instanceof IntegrationSourceError
      ? error
      : new IntegrationSourceError('INVALID_CONTENT');
  } finally {
    reader.releaseLock();
  }
}

export async function fetchIntegrationSource(
  provider: IntegrationProvider,
  rawTarget: string,
  token: string,
) {
  const target = integrationTarget(provider, rawTarget);
  if (!target || !/^[a-zA-Z\d_.-]{16,1024}$/u.test(token)) {
    throw new IntegrationSourceError('INVALID_CONTENT');
  }
  const github = provider === 'GITHUB';
  const endpoint = github
    ? `https://api.github.com/repos/${target.split('/').map(encodeURIComponent).join('/')}/readme`
    : `https://api.notion.com/v1/pages/${target}/markdown?markdown_version=v2`;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: github ? 'application/vnd.github+json' : 'application/json',
        'User-Agent': 'Cortexa-Integration',
        ...(github
          ? { 'X-GitHub-Api-Version': '2026-03-10' }
          : { 'Notion-Version': '2026-12-01' }),
      },
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new IntegrationSourceError('PROVIDER_UNAVAILABLE');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    if (
      response.status === 429 ||
      response.headers.get('x-ratelimit-remaining') === '0'
    ) {
      throw new IntegrationSourceError('RATE_LIMITED');
    }
    if (response.status === 401 || response.status === 403)
      throw new IntegrationSourceError('ACCESS_DENIED');
    if (response.status === 404) throw new IntegrationSourceError('NOT_FOUND');
    throw new IntegrationSourceError('PROVIDER_UNAVAILABLE');
  }
  const data = await boundedJson(response);
  let text: string;
  if (github) {
    if (
      data?.type !== 'file' ||
      data.encoding !== 'base64' ||
      typeof data.content !== 'string'
    ) {
      throw new IntegrationSourceError('INVALID_CONTENT');
    }
    const encoded = data.content.replace(/\s/gu, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(encoded))
      throw new IntegrationSourceError('INVALID_CONTENT');
    const bytes = Buffer.from(encoded, 'base64');
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new IntegrationSourceError('INVALID_CONTENT');
    }
  } else {
    if (
      data?.object !== 'page_markdown' ||
      data.truncated !== false ||
      typeof data.markdown !== 'string' ||
      (Array.isArray(data.unknown_block_ids) && data.unknown_block_ids.length)
    ) {
      throw new IntegrationSourceError('INVALID_CONTENT');
    }
    text = data.markdown.replace(
      /(https:\/\/[^\s<>()?]+)\?[^\s<>()]+/giu,
      '$1',
    );
  }
  if (
    !text.trim() ||
    text.includes('\0') ||
    Buffer.byteLength(text) > MAX_DOCUMENT_BYTES
  ) {
    throw new IntegrationSourceError('INVALID_CONTENT');
  }
  return {
    text,
    revision: createHash('sha256').update(text).digest('hex'),
    source: github
      ? `https://github.com/${target}`
      : `https://www.notion.so/${target.replaceAll('-', '')}`,
  };
}
