import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

const BLOCK = 512;
const EMPTY_BLOCK = Buffer.alloc(BLOCK);

// POSIX ustar regular-file entries. Callers supply only fixed ASCII paths.
function header(name: string, size: number) {
  if (!/^[a-z0-9./_-]{1,100}$/.test(name) || size > 0o77777777777) {
    throw new Error('Invalid personal archive entry.');
  }
  const block = Buffer.alloc(BLOCK);
  block.write(name, 0, 'ascii');
  block.write('0000600', 100, 'ascii');
  block.write('0000000', 108, 'ascii');
  block.write('0000000', 116, 'ascii');
  block.write(size.toString(8).padStart(11, '0'), 124, 'ascii');
  block.write('00000000000', 136, 'ascii');
  block.fill(0x20, 148, 156);
  block.write('0', 156, 'ascii');
  block.write('ustar\x0000', 257, 'ascii');
  const checksum = block.reduce((total, value) => total + value, 0);
  block.write(`${checksum.toString(8).padStart(6, '0')}\x00 `, 148, 'ascii');
  return block;
}

export async function* archiveFile(name: string, source: string | Buffer) {
  const size =
    typeof source === 'string' ? (await stat(source)).size : source.length;
  yield header(name, size);
  if (typeof source === 'string') {
    for await (const chunk of createReadStream(
      source,
    ) as AsyncIterable<Buffer>) {
      yield chunk;
    }
  } else {
    yield source;
  }
  const padding = (BLOCK - (size % BLOCK)) % BLOCK;
  if (padding) yield EMPTY_BLOCK.subarray(0, padding);
}

export const ARCHIVE_END = Buffer.alloc(2 * BLOCK);
