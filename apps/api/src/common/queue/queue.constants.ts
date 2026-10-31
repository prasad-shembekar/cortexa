export const QUEUE = {
  SEARCH_SYNC: 'search-sync',
  ATTACHMENT_PROCESSING: 'attachment-processing',
  AI_EXTRACT: 'ai-extract',
  AI_EMBED: 'ai-embed',
  URL_CAPTURE: 'url-capture',
  AGENT_RUN: 'agent-run',
} as const;

export type QueueName = (typeof QUEUE)[keyof typeof QUEUE];
