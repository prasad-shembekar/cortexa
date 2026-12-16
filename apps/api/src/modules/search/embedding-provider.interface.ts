export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface EmbeddingProvider {
  readonly providerName: string;
  readonly model: string;
  readonly dimensions: number;
  isConfigured(): boolean;
  embed(texts: string[], scope?: AiUsageScope): Promise<number[][]>;
}
import type { AiUsageScope } from '../billing/ai-usage.service';
