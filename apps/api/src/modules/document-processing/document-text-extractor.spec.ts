import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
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

  it('decodes DOCX entities once without turning encoded markup into tags', () => {
    const decode = (
      extractor as unknown as {
        decodeDocxXmlEntities: (value: string) => string;
      }
    ).decodeDocxXmlEntities;

    expect(decode.call(extractor, '&amp;lt;script&amp;gt; &quot;safe&quot;')).toBe(
      '&lt;script&gt; "safe"',
    );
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

  it('rejects non-HTTPS OCR endpoints outside local development', async () => {
    config.get = jest.fn((key: string) =>
      key === 'DOCUMENT_OCR_ENDPOINT' ? 'http://example.com/ocr' : undefined,
    );

    await expect(
      extractor.extract(Buffer.from('image'), 'image/png'),
    ).rejects.toThrow(
      new ServiceUnavailableException(
        'The OCR endpoint must use HTTPS outside local development.',
      ),
    );
  });

  it('rejects oversized OCR provider responses before parsing', async () => {
    config.get = jest.fn((key: string) =>
      key === 'DOCUMENT_OCR_ENDPOINT' ? 'http://localhost:8080/ocr' : undefined,
    );
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', {
        status: 200,
        headers: { 'content-length': String(6 * 1024 * 1024) },
      }),
    );

    await expect(
      extractor.extract(Buffer.from('image'), 'image/png'),
    ).rejects.toThrow('OCR provider response exceeds the 5 MB response limit.');

    fetchMock.mockRestore();
  });

  it('fails clearly when OCR is required but not configured', async () => {
    config.get = jest.fn().mockReturnValue(undefined);

    await expect(
      extractor.extract(Buffer.from('image'), 'image/png'),
    ).rejects.toThrow('DOCUMENT_OCR_ENDPOINT is not configured');
  });
});
