import type { DocumentClassification } from '@prisma/client';

const TEXT_RULES = [
  {
    classification: 'INVOICE',
    signals: [
      /\binvoice\b/iu,
      /\b(?:due date|amount due|bill to|balance due)\b/iu,
      /\b(?:subtotal|unit price|payment terms)\b/iu,
    ],
    lead: /\binvoice\b/iu,
  },
  {
    classification: 'AGREEMENT',
    signals: [
      /\b(?:agreement|contract)\b/iu,
      /\b(?:signed by|parties|effective date)\b/iu,
      /\b(?:governing law|liability|termination)\b/iu,
    ],
    lead: /\b(?:agreement|contract)\b/iu,
  },
  {
    classification: 'RESEARCH',
    signals: [
      /\b(?:abstract|research question)\b/iu,
      /\b(?:methodology|methods|experiment)\b/iu,
      /\b(?:results|references|discussion)\b/iu,
    ],
    lead: /\b(?:abstract|research question)\b/iu,
  },
  {
    classification: 'MEETING_NOTES',
    signals: [
      /\b(?:meeting|minutes)\b/iu,
      /\b(?:agenda|attendees)\b/iu,
      /\b(?:action items|decisions|next steps)\b/iu,
    ],
    lead: /\b(?:meeting|minutes)\b/iu,
  },
] as const;

export function classifyDocument(
  text: string,
  mimeType: string,
): DocumentClassification {
  if (mimeType === 'text/csv' || mimeType === 'application/json')
    return 'DATASET';
  if (mimeType.startsWith('audio/') || mimeType.startsWith('video/'))
    return 'MEDIA';
  const sample = text.slice(0, 32_000).replace(/\s+/gu, ' ');
  let best = 1;
  let result: DocumentClassification = mimeType.startsWith('image/')
    ? 'IMAGE'
    : 'GENERAL';
  for (const { classification, signals, lead } of TEXT_RULES) {
    if (!lead.test(sample)) continue;
    const score = signals.filter((signal) => signal.test(sample)).length;
    if (score > best) {
      best = score;
      result = classification;
    }
  }
  return result;
}
