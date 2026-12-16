import { writeFile } from 'node:fs/promises';
import { renderDocumentPreview } from './render-document-preview';

describe('visual document rendering', () => {
  it('rasterizes just the first PDF page and produces two bounded images', async () => {
    const webp = Buffer.from('RIFF1234WEBP');
    const runner = jest.fn(async (exe: string, args: string[]) => {
      if (exe === 'vipsheader') return '600';
      if (exe === 'vipsthumbnail') {
        await writeFile(args[3].split('[')[0], webp);
      }
      return '';
    });
    await expect(
      renderDocumentPreview(
        Buffer.from('%PDF-fixture'),
        'application/pdf',
        runner,
      ),
    ).resolves.toEqual({ thumbnail: webp, preview: webp });
    const [first] = runner.mock.calls;
    expect(first[0]).toBe('pdftoppm');
    expect(first[1].slice(0, 5)).toEqual(['-f', '1', '-l', '1', '-singlefile']);
    expect(
      runner.mock.calls
        .filter(([exe]) => exe === 'vipsthumbnail')
        .map(([, args]) => args[1]),
    ).toEqual(['320x320>', '1200x1200>']);
  });

  it('rejects oversized dimensions before creating either image', async () => {
    const runner = jest.fn(() => Promise.resolve('5000'));
    await expect(
      renderDocumentPreview(Buffer.from('fixture'), 'image/png', runner),
    ).rejects.toThrow('dimensions exceed');
    expect(runner).toHaveBeenCalledTimes(2);
  });
});
