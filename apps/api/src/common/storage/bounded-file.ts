import { open } from 'node:fs/promises';

export async function readBoundedFile(path: string, maximum: number) {
  const file = await open(path, 'r');
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > maximum) return null;
    const chunks: Buffer[] = [];
    let length = 0;
    const stream = file.createReadStream({
      autoClose: false,
      start: 0,
      end: maximum,
    });
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      length += chunk.length;
      if (length > maximum) return null;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, length);
  } finally {
    await file.close();
  }
}
