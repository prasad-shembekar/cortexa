import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { extractLocalOcr } from './local-document-ocr';

const MAX_DOCX_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_PDF_STREAM_BYTES = 10 * 1024 * 1024;
const MAX_OCR_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OCR_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_DOCX_ARCHIVE_ENTRIES = 10_000;

export interface ExtractedDocument {
  text: string;
  extractionMethod: 'plain-text' | 'docx-xml' | 'pdf-text' | 'ocr';
}

@Injectable()
export class DocumentTextExtractor {
  constructor(private readonly config: ConfigService) {}

  async extract(buffer: Buffer, mimeType: string): Promise<ExtractedDocument> {
    if (buffer.length === 0) {
      throw new BadRequestException('The uploaded document is empty.');
    }

    if (['text/plain', 'text/markdown', 'text/csv'].includes(mimeType)) {
      return {
        text: buffer.toString('utf8'),
        extractionMethod: 'plain-text',
      };
    }

    if (mimeType === 'application/json') {
      const value: unknown = JSON.parse(buffer.toString('utf8'));
      return {
        text: JSON.stringify(value, null, 2),
        extractionMethod: 'plain-text',
      };
    }

    if (
      mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return {
        text: this.extractDocx(buffer),
        extractionMethod: 'docx-xml',
      };
    }

    if (mimeType === 'application/pdf') {
      const text = this.extractPdfText(buffer);

      if (text.trim()) {
        return { text, extractionMethod: 'pdf-text' };
      }

      return this.extractWithOcr(buffer, mimeType);
    }

    if (mimeType.startsWith('image/')) {
      return this.extractWithOcr(buffer, mimeType);
    }

    throw new BadRequestException(
      `Document type is not supported for extraction: ${mimeType}`,
    );
  }

  private extractDocx(buffer: Buffer): string {
    const xml = this.readDocxDocumentXml(buffer);

    const parts = xml.matchAll(
      /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t\s*>|<(w:tab|w:br)(?:\s[^>]*)?\s*\/>|<\/w:p\s*>/g,
    );
    const text = Array.from(
      parts,
      ([, run, boundary]) => run ?? (boundary === 'w:tab' ? '\t' : '\n'),
    ).join('');

    return this.decodeDocxXmlEntities(text).trim();
  }

  private decodeDocxXmlEntities(value: string): string {
    // Decode once. Angle-bracket entities remain encoded so document text
    // cannot be reinterpreted as markup by a downstream HTML consumer.
    return value.replace(/&(?:amp|quot|apos);/g, (entity) => {
      switch (entity) {
        case '&amp;':
          return '&';
        case '&quot;':
          return '"';
        case '&apos;':
          return "'";
        default:
          return entity;
      }
    });
  }

  private readDocxDocumentXml(buffer: Buffer): string {
    const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));

    if (eocd < 0 || eocd + 22 > buffer.length) {
      throw new BadRequestException('The DOCX archive is invalid.');
    }

    const entries = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    let documentXml: string | null = null;
    let hasContentTypes = false;

    if (entries > MAX_DOCX_ARCHIVE_ENTRIES) {
      throw new BadRequestException(
        'The DOCX archive contains too many entries.',
      );
    }

    for (let index = 0; index < entries; index += 1) {
      if (
        offset + 46 > buffer.length ||
        buffer.readUInt32LE(offset) !== 0x02014b50
      ) {
        throw new BadRequestException('The DOCX archive is malformed.');
      }

      const method = buffer.readUInt16LE(offset + 10);
      const compressedSize = buffer.readUInt32LE(offset + 20);
      const uncompressedSize = buffer.readUInt32LE(offset + 24);
      const nameLength = buffer.readUInt16LE(offset + 28);
      const extraLength = buffer.readUInt16LE(offset + 30);
      const commentLength = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const entryEnd = offset + 46 + nameLength + extraLength + commentLength;

      if (entryEnd > buffer.length) {
        throw new BadRequestException('The DOCX archive is malformed.');
      }

      const name = buffer.toString(
        'utf8',
        offset + 46,
        offset + 46 + nameLength,
      );

      if (name === '[Content_Types].xml') {
        hasContentTypes = true;
      }

      if (name === 'word/document.xml') {
        if (
          uncompressedSize > MAX_DOCX_DOCUMENT_XML_BYTES ||
          compressedSize > MAX_DOCX_DOCUMENT_XML_BYTES ||
          (compressedSize > 0 && uncompressedSize / compressedSize > 100)
        ) {
          throw new BadRequestException(
            'The DOCX document XML exceeds safe extraction limits.',
          );
        }

        if (
          localOffset + 30 > buffer.length ||
          buffer.readUInt32LE(localOffset) !== 0x04034b50
        ) {
          throw new BadRequestException(
            'The DOCX local file header is malformed.',
          );
        }

        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLength + localExtraLength;
        const dataEnd = dataStart + compressedSize;

        if (dataEnd > buffer.length) {
          throw new BadRequestException(
            'The DOCX compressed data is truncated.',
          );
        }

        const compressed = buffer.subarray(dataStart, dataEnd);

        if (method === 0) {
          documentXml = compressed.toString('utf8');
        } else if (method === 8) {
          documentXml = inflateRawSync(compressed, {
            maxOutputLength: MAX_DOCX_DOCUMENT_XML_BYTES,
          }).toString('utf8');
        } else {
          throw new BadRequestException(
            'The DOCX compression method is unsupported.',
          );
        }
      }

      offset = entryEnd;
    }

    if (!hasContentTypes || !documentXml) {
      throw new BadRequestException('The file is not a valid DOCX document.');
    }

    return documentXml;
  }

  private extractPdfText(buffer: Buffer): string {
    const source = buffer.toString('latin1');
    const output: string[] = [];
    const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;

    while ((match = streamPattern.exec(source)) !== null) {
      const start = match.index + match[0].indexOf(match[1]);
      const streamLength = Buffer.byteLength(match[1], 'latin1');
      if (streamLength > MAX_PDF_STREAM_BYTES) continue;
      let stream = Buffer.from(buffer.subarray(start, start + streamLength));

      if (
        source
          .slice(Math.max(0, match.index - 500), match.index)
          .includes('/FlateDecode')
      ) {
        try {
          stream = inflateSync(stream, {
            maxOutputLength: MAX_PDF_STREAM_BYTES,
          });
        } catch {
          continue;
        }
      }

      const decoded = stream.toString('latin1');
      const operators = /\((?:\\.|[^\\)])*\)\s*Tj|\[(.*?)\]\s*TJ/g;
      let item: RegExpExecArray | null;

      while ((item = operators.exec(decoded)) !== null) {
        const literals = item[0].startsWith('[')
          ? [...(item[1] ?? '').matchAll(/\((?:\\.|[^\\)])*\)/g)].map((part) =>
              this.decodePdfLiteral(part[0]),
            )
          : [
              this.decodePdfLiteral(
                item[0].slice(0, item[0].lastIndexOf(')') + 1),
              ),
            ];

        output.push(literals.join(''));
      }
    }

    return output.join(' ').replace(/\s+/g, ' ').trim();
  }

  private decodePdfLiteral(value: string): string {
    return value
      .slice(1, -1)
      .replace(
        /\\([nrtbf()\\])/g,
        (_match, character: string) =>
          ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[character] ??
          character,
      )
      .replace(/\\([0-7]{1,3})/g, (_match, octal: string) =>
        String.fromCharCode(parseInt(octal, 8)),
      );
  }

  private async extractWithOcr(
    buffer: Buffer,
    mimeType: string,
  ): Promise<ExtractedDocument> {
    if (buffer.length > MAX_OCR_INPUT_BYTES) {
      throw new BadRequestException(
        'The document exceeds the 20 MB OCR input limit.',
      );
    }
    if (this.config.get<string>('DOCUMENT_OCR_ENGINE') === 'tesseract') {
      const text = await extractLocalOcr(
        buffer,
        mimeType,
        this.config.get<string>('DOCUMENT_OCR_LANGUAGE', 'eng'),
      );
      return { text, extractionMethod: 'ocr' };
    }
    const endpoint = this.config.get<string>('DOCUMENT_OCR_ENDPOINT');
    if (!endpoint) {
      throw new ServiceUnavailableException(
        'OCR is required but DOCUMENT_OCR_ENDPOINT is not configured.',
      );
    }

    let ocrUrl: URL;
    try {
      ocrUrl = new URL(endpoint);
    } catch {
      throw new ServiceUnavailableException(
        'DOCUMENT_OCR_ENDPOINT must be a valid URL.',
      );
    }

    const isLocalEndpoint = ['localhost', '127.0.0.1', '[::1]'].includes(
      ocrUrl.hostname,
    );
    if (
      ocrUrl.username ||
      ocrUrl.password ||
      (ocrUrl.protocol !== 'https:' &&
        !(
          ocrUrl.protocol === 'http:' &&
          process.env.NODE_ENV !== 'production' &&
          isLocalEndpoint
        ))
    ) {
      throw new ServiceUnavailableException(
        'The OCR endpoint must use HTTPS outside local development.',
      );
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const apiKey = this.config.get<string>('DOCUMENT_OCR_API_KEY');

    if (apiKey) headers.authorization = `Bearer ${apiKey}`;

    const response = await fetch(ocrUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mimeType,
        contentBase64: buffer.toString('base64'),
      }),
      signal: AbortSignal.timeout(60000),
      redirect: 'error',
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new ServiceUnavailableException(
        `OCR provider returned HTTP ${response.status}.`,
      );
    }

    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > MAX_OCR_RESPONSE_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      throw new ServiceUnavailableException(
        'OCR provider response exceeds the 5 MB response limit.',
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new ServiceUnavailableException(
        'OCR provider returned an empty response body.',
      );
    }

    const responseChunks: Uint8Array[] = [];
    let responseBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      responseBytes += value.byteLength;
      if (responseBytes > MAX_OCR_RESPONSE_BYTES) {
        await reader.cancel();
        throw new ServiceUnavailableException(
          'OCR provider response exceeds the 5 MB response limit.',
        );
      }
      responseChunks.push(value);
    }

    let result: unknown;
    try {
      result = JSON.parse(
        Buffer.concat(responseChunks).toString('utf8'),
      ) as unknown;
    } catch {
      throw new ServiceUnavailableException(
        'OCR provider returned invalid JSON.',
      );
    }

    if (
      !result ||
      typeof result !== 'object' ||
      !('text' in result) ||
      typeof result.text !== 'string'
    ) {
      throw new ServiceUnavailableException(
        'OCR provider response must contain a text field.',
      );
    }

    return { text: result.text, extractionMethod: 'ocr' };
  }
}
