import { ConfigService } from '@nestjs/config';
import { SearchRepository } from '../search/search.repository';
import { KnowledgeAssistantService } from './knowledge-assistant.service';

describe('KnowledgeAssistantService', () => {
  const searchRepository = {
    retrieveRelevantChunks: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string, fallback?: string | number) => {
      const values: Record<string, string | number> = {
        AI_CHAT_API_KEY: 'test-key',
        AI_CHAT_API_URL: 'https://example.test/v1/chat/completions',
        AI_CHAT_MODEL: 'test-model',
        AI_CHAT_TIMEOUT_MS: 30_000,
      };
      return values[key] ?? fallback;
    }),
  };
  let service: KnowledgeAssistantService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new KnowledgeAssistantService(
      searchRepository as unknown as SearchRepository,
      config as unknown as ConfigService,
    );
  });

  it('returns a no-evidence response without calling the model', async () => {
    searchRepository.retrieveRelevantChunks.mockResolvedValue([]);
    await expect(service.ask('user-a', 'What was decided?')).resolves.toEqual({
      answer:
        'I could not find relevant information in your indexed documents. ' +
        'Upload and process relevant documents, then try again.',
      citations: [],
    });
  });

  it('retrieves only the current user sources and returns citation metadata', async () => {
    searchRepository.retrieveRelevantChunks.mockResolvedValue([
      {
        chunkId: 'chunk-1',
        contentId: 'content-1',
        attachmentId: 'attachment-1',
        chunkIndex: 0,
        title: 'Launch plan',
        text: 'The launch is scheduled for December.',
        similarity: 0.91,
      },
    ]);
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: 'The launch is scheduled for December. [S1]',
              },
            },
          ],
        }),
    });

    try {
      const result = await service.ask('user-a', 'When is the launch?');
      expect(searchRepository.retrieveRelevantChunks).toHaveBeenCalledWith(
        'user-a',
        'When is the launch?',
        8,
      );
      expect(result.answer).toContain('[S1]');
      expect(result.citations[0]).toMatchObject({
        reference: 'S1',
        contentId: 'content-1',
        attachmentId: 'attachment-1',
      });
    } finally {
      global.fetch = originalFetch;
    }
  });
});
