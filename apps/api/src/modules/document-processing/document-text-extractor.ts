import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { inflateRawSync, inflateSync } from 'node:zlib';

export interface ExtractedDocument {
  text: string;
  extractionMethod: 'plain-text' | 'docx-xml' | 'pdf-text' | 'ocr';
}

@Injectable()
export class DocumentTextExtractor {
  constructor(private readonly config: ConfigService) {}

  async extract(
    buffer: Buffer,
    mimeType: string,
  ): Promise<ExtractedDocument> {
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

    return xml
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .trim();
  }

  private readDocxDocumentXml(buffer: Buffer): string {
    const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));

    if (eocd < 0) {
      throw new BadRequestException('The DOCX archive is invalid.');
    }

    const entries = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);

    for (let index = 0; index < entries; index += 1) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) {
        throw new BadRequestException('The DOCX archive is malformed.');
      }

      const method = buffer.readUInt16LE(offset + 10);
      const size = buffer.readUInt32LE(offset + 20);
      const nameLength = buffer.readUInt16LE(offset + 28);
      const extraLength = buffer.readUInt16LE(offset + 30);
      const commentLength = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const name = buffer.toString(
        'utf8',
        offset + 46,
        offset + 46 + nameLength,
      );

      if (name === 'word/document.xml') {
        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const start = localOffset + 30 + localNameLength + localExtraLength;
        const compressed = buffer.subarray(start, start + size);

        if (method === 0) return compressed.toString('utf8');
        if (method === 8) return inflateRawSync(compressed).toString('utf8');

        throw new BadRequestException(
          'The DOCX compression method is unsupported.',
        );
      }

      offset += 46 + nameLength + extraLength + commentLength;
    }

    throw new BadRequestException(
      'The DOCX file does not contain document XML.',
    );
  }

  private extractPdfText(buffer: Buffer): string {
    const source = buffer.toString('latin1');
    const output: string[] = [];
    const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;

    while ((match = streamPattern.exec(source)) !== null) {
      const start = match.index + match[0].indexOf(match[1]);
      let stream = Buffer.from(
        buffer.subarray(
          start,
          start + Buffer.byteLength(match[1], 'latin1'),
        ),
      );

      if (
        source
          .slice(Math.max(0, match.index - 500), match.index)
          .includes('/FlateDecode')
      ) {
        try {
          stream = inflateSync(stream);
        } catch {
          continue;
        }
      }

      const decoded = stream.toString('latin1');
      const operators = /\((?:\\.|[^\\)])*\)\s*Tj|\[(.*?)\]\s*TJ/g;
      let item: RegExpExecArray | null;

      while ((item = operators.exec(decoded)) !== null) {
        const literals = item[0].startsWith('[')
          ? [...(item[1] ?? '').matchAll(/\((?:\\.|[^\\)])*\)/g)].map(
              (part) => this.decodePdfLiteral(part[0]),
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
          ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[
            character
          ] ?? character,
      )
      .replace(/\\([0-7]{1,3})/g, (_match, octal: string) =>
        String.fromCharCode(parseInt(octal, 8)),
      );
  }

  private async extractWithOcr(
    buffer: Buffer,
    mimeType: string,
  ): Promise<ExtractedDocument> {
    const endpoint = this.config.get<string>('DOCUMENT_OCR_ENDPOINT');

    if (!endpoint) {
      throw new ServiceUnavailableException(
        'OCR is required but DOCUMENT_OCR_ENDPOINT is not configured.',
      );
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const apiKey = this.config.get<string>('DOCUMENT_OCR_API_KEY');

    if (apiKey) headers.authorization = `Bearer ${apiKey}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mimeType,
        contentBase64: buffer.toString('base64'),
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `OCR provider returned HTTP ${response.status}.`,
      );
    }

    const result: unknown = await response.json();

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
