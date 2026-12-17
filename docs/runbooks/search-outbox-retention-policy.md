# Search outbox retention policy

- Processed events: retain for 30 days after `processedAt`, then delete in bounded batches.
- Dead-letter events: retain until an operator explicitly resolves the incident; never remove them through routine cleanup.
- Replay audit records: retain for at least 1 year. They must not contain document content or credentials.
- Pending and processing events: never remove through routine cleanup.

After an incident is resolved, run `pnpm --filter api outbox:retain --queue search --event-id ID --actor OPERATOR --reason REASON` to inspect the selected dead letter. Add `--apply` to record its resolution and remove the dead letter atomically. Use `documents` or `embeddings` for the other queues. Record the incident reference and outcome without document text, credentials or user contact details.

Schedule `docker/operations/maintain-outboxes.sh` on the release host under its deployment account. It uses the verified rollout manifest, shares the rollout lock and prunes processed events and expired audit entries. Resolution records are retained for at least one year. The maintenance command leaves unresolved dead letters available for replay or incident review.
