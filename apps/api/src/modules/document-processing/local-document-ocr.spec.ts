import { extractLocalOcr } from './local-document-ocr';

describe('local OCR', () => {
  it('rasterizes each PDF page and assembles OCR results in page order', async () => {
    let page = 0;
    const run = jest.fn((exe: string) => {
      if (exe === 'pdfinfo') return Promise.resolve('Pages: 2\n');
      if (exe === 'tesseract') return Promise.resolve(`Page ${++page}`);
      return Promise.resolve('');
    });
    await expect(
      extractLocalOcr(
        Buffer.from('%PDF-fixture'),
        'application/pdf',
        'eng',
        run,
      ),
    ).resolves.toBe('Page 1\n\nPage 2');
    expect(run.mock.calls.map(([exe]) => exe)).toEqual([
      'pdfinfo',
      'pdftoppm',
      'tesseract',
      'pdftoppm',
      'tesseract',
    ]);
  });

  it('rejects out-of-budget PDFs before invoking a decoder', async () => {
    const run = jest.fn(() => Promise.resolve('Pages: 21\n'));
    await expect(
      extractLocalOcr(
        Buffer.from('%PDF-fixture'),
        'application/pdf',
        'eng',
        run,
      ),
    ).rejects.toThrow('1–20 pages');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('routes supported image bytes directly to OCR and rejects unreadable results', async () => {
    const run = jest.fn(() => Promise.resolve('  '));
    await expect(
      extractLocalOcr(Buffer.from('fixture'), 'image/png', 'eng', run),
    ).rejects.toThrow('did not detect readable text');
    expect(run.mock.calls).toHaveLength(1);
  });
});
