import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { archiveFile, ARCHIVE_END } from '../auth/personal-archive-format';
import { parseLibraryArchive } from './library-archive-import';

async function makeArchive(entries: Record<string, string>) {
  const blocks: Buffer[] = [];
  for (const [name, value] of Object.entries(entries)) {
    for await (const block of archiveFile(name, Buffer.from(value)))
      blocks.push(block);
  }
  return gzipSync(Buffer.concat([...blocks, ARCHIVE_END]));
}

const file = 'original file';
const filePath = 'files/' + createHash('sha256').update('asset').digest('hex');
const workspace = JSON.stringify({
  format: 'cortexa.personal-workspace.v1',
  contents: [{ id: 'note', title: 'Archived note', type: 'NOTE' }],
  attachments: [
    {
      id: 'asset',
      contentId: 'note',
      originalFileName: 'note.txt',
      mimeType: 'text/plain',
      size: Buffer.byteLength(file),
    },
  ],
});

describe('portable archive input', () => {
  it('matches original files to declared content', async () => {
    const entries = {
      'workspace.json': workspace,
      'attachments.jsonl': JSON.stringify({
        id: 'asset',
        archivePath: filePath,
      }),
      [filePath]: file,
    };
    await expect(
      parseLibraryArchive(await makeArchive(entries)),
    ).resolves.toMatchObject({
      uploads: [
        {
          contentId: 'note',
          originalname: 'note.txt',
          buffer: Buffer.from(file),
        },
      ],
    });
  });

  it('rejects unrecognized paths, missing files and mismatched sizes', async () => {
    const invalidEntries: Record<string, string>[] = [
      { [filePath]: file, 'outside.txt': file },
      {},
      { [filePath]: 'truncated' },
    ];
    for (const files of invalidEntries) {
      await expect(
        parseLibraryArchive(
          await makeArchive({
            'workspace.json': workspace,
            'attachments.jsonl': JSON.stringify({
              id: 'asset',
              archivePath: filePath,
            }),
            ...files,
          }),
        ),
      ).rejects.toThrow('valid Cortexa archive');
    }
  });
});
