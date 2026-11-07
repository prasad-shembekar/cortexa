# CTO Learning — Phase 7: Semantic & Hybrid Search

## Product outcome

Users can find their own indexed document content by meaning, not only exact words. Existing OpenSearch lexical search remains available and is combined with pgvector retrieval.

## Processing lifecycle

1. Document processing extracts and chunks source text.
2. Chunk rows and embedding outbox events are committed in the same PostgreSQL transaction.
3. A dedicated worker leases pending events with FOR UPDATE SKIP LOCKED.
4. The provider adapter creates a 1536-dimensional vector.
5. The worker upserts the vector using the chunk/provider/model uniqueness key.
6. Transient errors retry with bounded exponential backoff; terminal events remain in the dead-letter state and can be replayed with an operator/reason audit record.
7. Deleting a chunk cascades to its embedding and queued embedding event.

## Retrieval

- OpenSearch provides lexical candidates.
- pgvector provides cosine-distance candidates.
- User ownership is applied inside the SQL query, before candidate rows are returned.
- RRF combines ranked lists without adding incomparable raw scores.
- If the embedding provider is not configured or semantic retrieval is unavailable, normal search falls back to lexical results.

## CTO review points

- Why is the outbox written in the same transaction as chunks?
- Why is the embedding worker idempotent?
- Why must tenant ownership be a database predicate rather than an in-memory filter?
- Why is RRF safer than adding lexical and cosine scores?
- What must happen when the embedding model or vector dimensions change?

## Configuration

- EMBEDDING_API_URL
- EMBEDDING_API_KEY
- EMBEDDING_MODEL
- EMBEDDING_DIMENSIONS (currently constrained to 1536)
- EMBEDDING_TIMEOUT_MS

The provider is optional for lexical search. Embedding and RAG capabilities require a configured provider and successful document reprocessing/embedding.
