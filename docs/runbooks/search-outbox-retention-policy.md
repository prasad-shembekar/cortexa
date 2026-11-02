# Search outbox retention policy

- Processed events: retain for 30 days after `processedAt`, then delete in bounded batches.
- Dead-letter events: retain until an operator explicitly resolves the incident; never remove them through routine cleanup.
- Replay audit records: retain for at least 1 year. They must not contain document content or credentials.
- Pending and processing events: never remove through routine cleanup.
