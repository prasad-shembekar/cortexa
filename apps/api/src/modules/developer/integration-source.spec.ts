import {
  fetchIntegrationSource,
  integrationTarget,
} from './integration-source';

describe('read-only source integrations', () => {
  const token = 'offline_integration_fixture';

  it('uses the fixed GitHub REST endpoint and verifies UTF-8 README content', async () => {
    const mocked = jest.spyOn(global, 'fetch').mockResolvedValueOnce(
      Response.json({
        type: 'file',
        encoding: 'base64',
        content: Buffer.from('# Release notes\nApproved changes').toString(
          'base64',
        ),
      }),
    );
    try {
      await expect(
        fetchIntegrationSource('GITHUB', 'Owner/Project', token),
      ).resolves.toMatchObject({
        text: '# Release notes\nApproved changes',
        source: 'https://github.com/owner/project',
      });
      expect(mocked).toHaveBeenCalledWith(
        'https://api.github.com/repos/owner/project/readme',
        expect.objectContaining({ redirect: 'error' }),
      );
      expect(integrationTarget('GITHUB', 'owner/..')).toBeNull();
    } finally {
      mocked.mockRestore();
    }
  });

  it('imports complete Notion markdown and removes embedded query credentials', async () => {
    const mock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          object: 'page_markdown',
          truncated: false,
          markdown:
            'Approved [asset](https://files.example.com/page?preview=private)',
          unknown_block_ids: [],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          object: 'page_markdown',
          truncated: true,
          markdown: 'incomplete',
        }),
      );
    const page = '3c90c3cc0d444b5088888dd25736052a';
    try {
      await expect(
        fetchIntegrationSource('NOTION', page, token),
      ).resolves.toMatchObject({
        text: 'Approved [asset](https://files.example.com/page)',
      });
      await expect(
        fetchIntegrationSource('NOTION', page, token),
      ).rejects.toThrow('INVALID_CONTENT');
    } finally {
      mock.mockRestore();
    }
  });
});
