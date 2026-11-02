import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DocumentTextExtractor } from './document-text-extractor';

describe('DocumentTextExtractor', () => {
  const config = { get: jest.fn() } as unknown as ConfigService;
  const extractor = new DocumentTextExtractor(config);

  it('extracts UTF-8 plain text', async () => {
    await expect(
      extractor.extract(Buffer.from('hello world'), 'text/plain'),
    ).resolves.toEqual({
      text: 'hello world',
      extractionMethod: 'plain-text',
    });
  });

  it('pretty prints valid JSON for downstream chunking', async () => {
    const result = await extractor.extract(
      Buffer.from('{"name":"Information OS"}'),
      'application/json',
    );

    expect(result.text).toContain('"Information OS"');
    expect(result.extractionMethod).toBe('plain-text');
  });

  it('rejects empty documents', async () => {
    await expect(
      extractor.extract(Buffer.alloc(0), 'text/plain'),
    ).rejects.toThrow(
      new BadRequestException('The uploaded document is empty.'),
    );
  });

  it('rejects unsupported MIME types', async () => {
    await expect(
      extractor.extract(Buffer.from('x'), 'application/octet-stream'),
    ).rejects.toThrow('Document type is not supported');
  });

  it('fails clearly when OCR is required but not configured', async () => {
    config.get = jest.fn().mockReturnValue(undefined);

    await expect(
      extractor.extract(Buffer.from('image'), 'image/png'),
    ).rejects.toThrow('DOCUMENT_OCR_ENDPOINT is not configured');
  });
});
