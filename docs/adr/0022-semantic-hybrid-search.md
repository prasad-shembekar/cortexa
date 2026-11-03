# ADR-0022: Semantic and Hybrid Search

- **Status:** Proposed for Milestone 3 implementation
- **Date:** 2026-11-03
- **Decision Type:** Architecture
- **Scope:** Document chunks, embeddings, search, workers, PostgreSQL, OpenSearch

## Context

The current search implementation provides lexical and fuzzy search through OpenSearch. Document ingestion now extracts text and persists version-locatable chunks in PostgreSQL, and the repository has durable processing and search outboxes. It does not yet persist embeddings or perform semantic retrieval.

The target architecture calls for PostgreSQL to remain the canonical store, OpenSearch to remain the lexical engine, and vector technology to be selected by measured requirements. It explicitly recommends evaluating pgvector before introducing a dedicated vector service.

## Decision

Evaluate PostgreSQL with the pgvector extension as the initial vector store. Retain OpenSearch for lexical retrieval. The user-facing search service will combine both ranked candidate sets using a documented hybrid-ranking strategy.

The implementation will use a provider-neutral embedding interface. The first concrete adapter must be configurable, have explicit request/response timeouts, bounded retries, strict response validation, and no provider credential in source control. Provider/model identity and dimensions are persisted with each embedding.

The initial embedding model contract is 1536 dimensions. A model or dimension change requires a new embedding-space version and a controlled re-embedding operation; vectors from incompatible spaces must never be compared.

## Data and processing

- Embeddings are derived data; source chunk text and provenance remain in PostgreSQL.
- A chunk embedding is unique by chunk, provider, model, and embedding-space version.
- Embedding generation is asynchronous and idempotent.
- Chunk creation and the durable embedding work intent must commit atomically.
- Workers must be restartable, lease/retry safe, bounded in concurrency, and support dead-letter inspection/replay.
- Re-embedding must not overwrite a different model's vectors.
- Deletion and authorization changes must invalidate derived vectors and search candidates.

## Retrieval and authorization

- Lexical candidates come from the existing OpenSearch repository.
- Semantic candidates come from pgvector cosine-distance search.
- Both candidate queries must be scoped by authenticated user ownership in the database query itself, not filtered after retrieval.
- Hybrid ranking must be deterministic, bounded, and covered by relevance tests; initial ranking will use Reciprocal Rank Fusion (RRF), not direct addition of incomparable lexical and cosine scores.
- Result records are revalidated against current PostgreSQL ownership/existence before being returned.
- Empty, unavailable, or unconfigured embedding providers must degrade predictably to lexical search; errors must be observable and must not leak source text or credentials.
- Retrieved document text is untrusted data and is never treated as system instructions.

## Operational and infrastructure choice

The local and CI PostgreSQL runtime must include pgvector. Use a pinned pgvector PostgreSQL 17 image rather than an unpinned latest tag. Production database compatibility and extension installation must be verified before deployment. If the hosting provider cannot support pgvector, stop and benchmark an OpenSearch k-NN alternative rather than silently adding another vector database.

## Security and privacy

- Enforce user ownership in every vector query.
- Never accept userId as an authorization claim from the search request; derive it from authenticated context.
- Do not send document text to an embedding provider unless provider configuration and data-processing policy permit it.
- Bound input characters, batch size, dimensions, response bytes, request duration, and per-job retries.
- Keep provider secrets in runtime secrets only.
- Ensure deletion removes embeddings and queued work, and add negative cross-user retrieval tests.

## Acceptance evidence

- Migration enables pgvector and creates dimension/model-aware embedding storage and required indexes.
- Integration tests apply all migrations against the pinned PostgreSQL/pgvector image.
- Provider contract tests cover valid vectors, malformed responses, timeouts, rate limits, and unavailable configuration.
- Outbox/worker tests cover atomic enqueue, duplicate delivery, lease recovery, retries, dead-lettering, replay, and deletion.
- Vector integration tests prove cosine retrieval and strict user isolation.
- Hybrid tests prove RRF ordering, deduplication, stable pagination, and lexical fallback.
- Reindex tests cover model version changes and partial failure recovery.
- Lint, typecheck, unit tests, integration tests, build, accessibility, and security workflows pass.

## Consequences

### Benefits

- Semantic retrieval is added without replacing the existing lexical engine.
- PostgreSQL remains the canonical source of truth and initial vector store.
- Provider portability and model-space isolation are explicit.
- Authorization is enforced before vector candidates can escape the database query.

### Trade-offs

- pgvector adds a PostgreSQL extension and operational/index-tuning responsibility.
- Hybrid retrieval introduces additional latency and ranking complexity.
- Embedding generation introduces external-provider cost and privacy requirements.
- Re-embedding is a managed operational workflow, not a schema-only change.
