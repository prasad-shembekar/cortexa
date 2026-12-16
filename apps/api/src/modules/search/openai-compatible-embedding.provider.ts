import {
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { EmbeddingProvider } from './embedding-provider.interface';
import {
  AiUsageService,
  providerUsage,
  type AiUsageScope,
} from '../billing/ai-usage.service';

const MAX_BATCH_SIZE = 64;
const MAX_INPUT_CHARACTERS = 8_000;
const EXPECTED_DIMENSIONS = 1536;

interface EmbeddingResponseItem {
  index: number;
  embedding: number[];
}

interface EmbeddingResponse {
  data: EmbeddingResponseItem[];
  model?: string;
}

function isEmbeddingResponse(value: unknown): value is EmbeddingResponse {
  if (typeof value !== 'object' || value === null || !('data' in value)) {
    return false;
  }

  const data = value.data;
  return (
    Array.isArray(data) &&
    data.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        'index' in item &&
        typeof item.index === 'number' &&
        'embedding' in item &&
        Array.isArray(item.embedding) &&
        item.embedding.every(
          (dimension: unknown) =>
            typeof dimension === 'number' && Number.isFinite(dimension),
        ),
    )
  );
}

@Injectable()
export class OpenAICompatibleEmbeddingProvider implements EmbeddingProvider {
  readonly providerName = 'openai-compatible';
  readonly dimensions = EXPECTED_DIMENSIONS;
  readonly model: string;

  constructor(
    private readonly config: ConfigService,
    @Optional() private readonly meter?: AiUsageService,
  ) {
    this.model = this.config.get<string>(
      'EMBEDDING_MODEL',
      'text-embedding-3-small',
    );
  }

  isConfigured(): boolean {
    return Boolean(this.config.get<string>('EMBEDDING_API_KEY'));
  }

  async embed(texts: string[], scope?: AiUsageScope): Promise<number[][]> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Embedding provider is not configured.',
      );
    }

    if (
      texts.length === 0 ||
      texts.length > MAX_BATCH_SIZE ||
      texts.some(
        (text) =>
          text.trim().length === 0 || text.length > MAX_INPUT_CHARACTERS,
      )
    ) {
      throw new Error(
        'Embedding batch or input size is outside allowed bounds.',
      );
    }

    const endpoint = this.config.get<string>(
      'EMBEDDING_API_URL',
      'https://api.openai.com/v1/embeddings',
    );
    const apiKey = this.config.get<string>('EMBEDDING_API_KEY');
    const timeout = this.config.get<number>('EMBEDDING_TIMEOUT_MS', 15000);
    const reservation = scope
      ? await this.meter?.reserve(scope, 'EMBEDDING', {
          input: texts.reduce(
            (size, text) => size + Buffer.byteLength(text),
            0,
          ),
          output: 0,
        })
      : undefined;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          input: texts,
          dimensions: this.dimensions,
        }),
        signal: AbortSignal.timeout(timeout),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException(
        'Embedding provider request failed.',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Embedding provider returned HTTP ${response.status}.`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ServiceUnavailableException(
        'Embedding provider returned invalid JSON.',
      );
    }
    await this.meter?.settle(reservation, providerUsage(payload, 'EMBEDDING'));

    if (!isEmbeddingResponse(payload) || payload.data.length !== texts.length) {
      throw new ServiceUnavailableException(
        'Embedding provider returned an invalid response shape.',
      );
    }

    const ordered = [...payload.data].sort((a, b) => a.index - b.index);
    if (
      ordered.some(
        (item, index) =>
          item.index !== index || item.embedding.length !== this.dimensions,
      )
    ) {
      throw new ServiceUnavailableException(
        'Embedding provider returned incompatible vector dimensions or indexes.',
      );
    }

    return ordered.map((item) => item.embedding);
  }
}
