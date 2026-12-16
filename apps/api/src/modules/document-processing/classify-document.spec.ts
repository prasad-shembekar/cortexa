import { classifyDocument } from './classify-document';

describe('document classification', () => {
  it.each([
    ['Invoice\n Amount due\nSubtotal', 'application/pdf', 'INVOICE'],
    [
      'Services Agreement\n Effective date\nGoverning law',
      'application/pdf',
      'AGREEMENT',
    ],
    ['Abstract\n Methods\n Results', 'text/plain', 'RESEARCH'],
    ['Meeting minutes\n Agenda\n Action items', 'text/plain', 'MEETING_NOTES'],
    ['The word agreement on its own is weak evidence', 'text/plain', 'GENERAL'],
    ['Invoice balance due', 'image/jpeg', 'INVOICE'],
    ['', 'image/jpeg', 'IMAGE'],
    ['invoice, subtotal', 'text/csv', 'DATASET'],
  ] as const)('classifies %s', (text, mimeType, expected) => {
    expect(classifyDocument(text, mimeType)).toBe(expected);
  });
});
