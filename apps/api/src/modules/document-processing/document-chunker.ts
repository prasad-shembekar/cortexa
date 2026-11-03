import { Injectable } from '@nestjs/common';

export interface DocumentTextChunk {
  chunkIndex: number;
  text: string;
  characterCount: number;
  startOffset: number;
  endOffset: number;
}

@Injectable()
export class DocumentChunker {
  chunk(
    text: string,
    maxCharacters = 1200,
    overlap = 150,
  ): DocumentTextChunk[] {
    const normalized = text
      .replace(/\r\n?/g, '\n')
      .replace(/[\t ]+/g, ' ')
      .trim();

    if (!normalized) return [];

    if (maxCharacters <= 0 || overlap < 0 || overlap >= maxCharacters) {
      throw new Error(
        'Chunk size must be positive and overlap must be smaller than chunk size.',
      );
    }

    const chunks: DocumentTextChunk[] = [];
    let start = 0;

    while (start < normalized.length) {
      let end = Math.min(start + maxCharacters, normalized.length);

      if (end < normalized.length) {
        const newline = normalized.lastIndexOf('\n', end);
        const sentence = normalized.lastIndexOf('. ', end);
        const boundary = Math.max(newline, sentence);

        if (boundary > start + Math.floor(maxCharacters * 0.6)) {
          end = boundary + 1;
        }
      }

      const rawValue = normalized.slice(start, end);
      const value = rawValue.trim();

      if (value) {
        const leadingWhitespace = rawValue.length - rawValue.trimStart().length;
        const startOffset = start + leadingWhitespace;
        chunks.push({
          chunkIndex: chunks.length,
          text: value,
          characterCount: value.length,
          startOffset,
          endOffset: startOffset + value.length,
        });
      }

      if (end >= normalized.length) break;
      start = Math.max(end - overlap, start + 1);
    }

    return chunks;
  }
}
