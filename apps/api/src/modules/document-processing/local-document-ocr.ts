import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const MAX_PAGES = 20;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const imageExtensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

type Command = (
  executable: string,
  args: string[],
  signal: AbortSignal,
) => Promise<string>;

export async function documentCommand(
  executable: string,
  args: string[],
  signal: AbortSignal,
) {
  try {
    const result = await exec(executable, args, {
      encoding: 'utf8',
      signal,
      maxBuffer: MAX_TEXT_BYTES,
      windowsHide: true,
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TMPDIR: tmpdir(),
        OMP_THREAD_LIMIT: '2',
        VIPS_CONCURRENCY: '2',
        LC_ALL: 'C',
      },
    });
    return result.stdout;
  } catch {
    throw new ServiceUnavailableException(
      'Local OCR could not process this document.',
    );
  }
}

export async function extractLocalOcr(
  bytes: Buffer,
  mimeType: string,
  language: string,
  run: Command = documentCommand,
): Promise<string> {
  const pdf = mimeType === 'application/pdf';
  const extension = pdf ? 'pdf' : imageExtensions.get(mimeType);
  if (!extension)
    throw new BadRequestException(
      'Local OCR does not support this image format.',
    );
  if (!/^[a-z]{3}(?:\+[a-z]{3}){0,4}$/.test(language)) {
    throw new ServiceUnavailableException(
      'The local OCR language configuration is invalid.',
    );
  }
  const directory = await mkdtemp(join(tmpdir(), 'cortexa-ocr-'));
  const signal = AbortSignal.timeout(90_000);
  try {
    const input = join(directory, 'input.' + extension);
    await writeFile(input, bytes, { mode: 0o600 });
    let pages = 1;
    if (pdf) {
      const info = await run('pdfinfo', [input], signal);
      pages = Number(/^Pages:\s+(\d+)$/m.exec(info)?.[1]);
      if (!Number.isInteger(pages) || pages < 1 || pages > MAX_PAGES) {
        throw new BadRequestException(
          `Scanned PDF OCR supports 1–${MAX_PAGES} pages.`,
        );
      }
    }
    const text: string[] = [];
    let outputBytes = 0;
    for (let page = 1; page <= pages; page++) {
      let image = input;
      if (pdf) {
        const output = join(directory, 'page');
        await run(
          'pdftoppm',
          [
            '-f',
            String(page),
            '-l',
            String(page),
            '-singlefile',
            '-scale-to',
            '1800',
            '-png',
            input,
            output,
          ],
          signal,
        );
        image = output + '.png';
      }
      const result = (
        await run(
          'tesseract',
          [image, 'stdout', '--oem', '1', '-l', language],
          signal,
        )
      ).trim();
      outputBytes += Buffer.byteLength(result);
      if (outputBytes > MAX_TEXT_BYTES)
        throw new BadRequestException('OCR output exceeds the 5 MB limit.');
      if (result) text.push(result);
    }
    const content = text.join('\n\n');
    if (!content)
      throw new BadRequestException('OCR did not detect readable text.');
    return content;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
