import { DocumentChunker } from './document-chunker';

describe('DocumentChunker', () => {
  const chunker = new DocumentChunker();

  it('normalizes whitespace and creates overlapping chunks', () => {
    const chunks = chunker.chunk('A'.repeat(30), 12, 3);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[0].characterCount).toBe(chunks[0].text.length);
    expect(chunks[0].text.slice(-3)).toBe(chunks[1].text.slice(0, 3));
  });

  it('records normalized source offsets for every chunk', () => {
    const source = '  Alpha beta gamma delta epsilon zeta.  ';
    const chunks = chunker.chunk(source, 12, 3);

    for (const chunk of chunks) {
      expect(chunk.endOffset - chunk.startOffset).toBe(chunk.text.length);
      expect(chunk.startOffset).toBeGreaterThanOrEqual(0);
      expect(chunk.endOffset).toBeLessThanOrEqual(
        source
          .replace(/\r\n?/g, '\n')
          .replace(/[\t ]+/g, ' ')
          .trim().length,
      );
    }
  });

  it('returns no chunks for empty input', () => {
    expect(chunker.chunk('  \n  ')).toEqual([]);
  });

  it('rejects invalid chunk configuration', () => {
    expect(() => chunker.chunk('text', 10, 10)).toThrow(
      'overlap must be smaller',
    );
  });
});
