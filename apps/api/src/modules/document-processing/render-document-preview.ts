import { BadRequestException } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { documentCommand } from './local-document-ocr';
import { readBoundedFile } from '../../common/storage/bounded-file';

export const PREVIEW_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];
export const PREVIEW_INPUT_LIMIT = 20 * 1024 * 1024;
const MAX_PIXELS = 16_000_000;
const EXTENSIONS = new Map([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

export async function renderDocumentPreview(
  bytes: Buffer,
  mimeType: string,
  run = documentCommand,
) {
  const extension = EXTENSIONS.get(mimeType);
  if (!extension || !bytes.length || bytes.length > PREVIEW_INPUT_LIMIT) {
    throw new BadRequestException(
      'This source is outside the visual preview limits.',
    );
  }
  const directory = await mkdtemp(join(tmpdir(), 'cortexa-preview-'));
  const signal = AbortSignal.timeout(30_000);
  try {
    const input = join(directory, 'source.' + extension);
    await writeFile(input, bytes, { mode: 0o600 });
    let image = input;
    if (mimeType === 'application/pdf') {
      const first = join(directory, 'page');
      await run(
        'pdftoppm',
        [
          '-f',
          '1',
          '-l',
          '1',
          '-singlefile',
          '-scale-to',
          '1600',
          '-png',
          input,
          first,
        ],
        signal,
      );
      image = first + '.png';
    }
    const dimensions = await Promise.all(
      ['width', 'height'].map(async (field) =>
        Number((await run('vipsheader', ['-f', field, image], signal)).trim()),
      ),
    );
    if (
      dimensions.some((value) => !Number.isInteger(value) || value < 1) ||
      dimensions[0] * dimensions[1] > MAX_PIXELS
    ) {
      throw new BadRequestException(
        'Image dimensions exceed visual preview limits.',
      );
    }
    const results: Buffer[] = [];
    for (const [name, edge, limit] of [
      ['thumb', 320, 160_000],
      ['preview', 1200, 1_500_000],
    ] as const) {
      const path = join(directory, name + '.webp');
      await run(
        'vipsthumbnail',
        [
          '--size',
          `${edge}x${edge}>`,
          '--output',
          path + '[Q=75,strip]',
          image,
        ],
        signal,
      );
      const result = await readBoundedFile(path, limit);
      if (!result)
        throw new BadRequestException(
          'Rendered preview exceeds its size limit.',
        );
      if (
        result.toString('ascii', 0, 4) !== 'RIFF' ||
        result.toString('ascii', 8, 12) !== 'WEBP'
      ) {
        throw new BadRequestException('The rendered preview is not WebP.');
      }
      results.push(result);
    }
    return { thumbnail: results[0], preview: results[1] };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
