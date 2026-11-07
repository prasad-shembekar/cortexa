# Embedding Outbox Operations

## Purpose

The embedding outbox durably records work created alongside document chunks. PostgreSQL is the source of truth; vectors are derived data.

## Health checks

Inspect queue depth by state:

    SELECT "status", COUNT(*) AS events, MIN("createdAt") AS oldest_event
    FROM "EmbeddingOutboxEvent"
    GROUP BY "status"
    ORDER BY "status";

Inspect events repeatedly failing:

    SELECT "id", "chunkId", "userId", "provider", "model", "attempts", "lastError", "updatedAt"
    FROM "EmbeddingOutboxEvent"
    WHERE "status" = 'DEAD_LETTER'
    ORDER BY "updatedAt" DESC;

## Recovery

1. Confirm the configured embedding endpoint, model, API key, and timeout.
2. Confirm the worker process is running (pnpm --filter api worker:dev in development).
3. Inspect the event error without copying source document text or provider credentials into tickets.
4. Confirm the referenced chunk and parent content still exist and belong to the event user.
5. Replay a dead-letter event only with an operator identity and reason: pnpm --filter api embedding-outbox:replay -- --event-id <id> --actor <operator> --reason <reason>. The operation records replay audit metadata.
6. Do not manually edit vector rows or change the model name to force compatibility.
7. Preview retention cleanup with pnpm --filter api embedding-outbox:prune -- --dry-run; run without --dry-run only after reviewing the eligible counts.
8. Reprocess the source attachment through the supported document-processing workflow when the chunk set itself is stale.

## Safety

- Never remove tenant predicates from retrieval SQL.
- Never expose this outbox or raw document text to ordinary user APIs.
- Keep provider keys in deployment secrets.
- A model change requires a controlled re-embedding strategy; vectors from different models must not be compared.
