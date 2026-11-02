# ADR-0020: Transactional Outbox for Search Index Synchronization

- **Status:** Implemented in draft PR — operational acceptance evidence pending
- **Date:** 2026-11-02
- **Decision Type:** Architecture
- **Scope:** Content, Folder, Attachment, Search, Worker
- **Supersedes:** The synchronous delivery mechanism described in ADR-0018; PostgreSQL remains the source of truth and OpenSearch remains derived.

## Context

ADR-0018 records service-level synchronization: a repository mutation commits to PostgreSQL and the application then calls OpenSearch. If the process exits or OpenSearch is unavailable between those operations, the database mutation remains committed while the search index becomes stale. Retrying the HTTP request is not a reliable recovery mechanism and can duplicate user-visible work.

## Decision

Persist a small search synchronization intent in PostgreSQL in the same database transaction as each searchable aggregate mutation. A dedicated worker process polls and leases outbox rows, projects the latest aggregate state into OpenSearch, and records completion or retry state.

The event contains identifiers and intent only; it does not duplicate document contents or trust client-supplied search payloads.

### Transaction boundary

Application command
  -> PostgreSQL transaction
       -> aggregate mutation
       -> outbox intent (same commit)
  -> COMMIT
  -> dedicated outbox worker
       -> lease with SELECT FOR UPDATE SKIP LOCKED
       -> read latest PostgreSQL state
       -> idempotent OpenSearch projection
       -> mark processed / retry / dead-letter

If either the aggregate mutation or outbox insert fails, the transaction rolls back. The application never reports a successful mutation without its durable synchronization intent.

## Event contract

Each event records:

- Entity type: CONTENT, FOLDER, or ATTACHMENT.
- Entity identifier and owning user identifier.
- Operation: UPSERT or DELETE.
- Delivery status: PENDING, PROCESSING, PROCESSED, or DEAD_LETTER.
- Attempt count, availability time, lease timestamp, completion timestamp, and bounded last-error text.

The outbox intentionally has no foreign key to the aggregate. A DELETE event must survive the deletion of the row it describes.

## Delivery and concurrency

- Workers claim bounded batches in a short PostgreSQL transaction using SELECT FOR UPDATE SKIP LOCKED.
- A lease timestamp allows another worker to reclaim events after a process crash.
- Index operations use deterministic OpenSearch document IDs and are safe to repeat.
- The claim query prevents concurrent delivery for the same aggregate while allowing independent aggregates to progress in parallel; a delayed retry does not block a newer eligible event for that aggregate.
- Every event reconciles the latest PostgreSQL state, regardless of whether its recorded intent was UPSERT or DELETE. This prevents a delayed DELETE from erasing a document after the entity has been restored.
- For UPSERT, the worker reads the latest aggregate state from PostgreSQL instead of replaying stale snapshots. Missing, soft-deleted, or no-longer-owned aggregates are projected as deletes.
- Content synchronization also reconciles its attachment documents so soft deletion and restoration do not leave orphaned attachment search results.
- A failed attempt is rescheduled with capped exponential backoff. After 12 attempts the event enters DEAD_LETTER and requires operator review.
- PostgreSQL remains the source of truth. OpenSearch is eventually consistent and can be rebuilt.

## Operational requirements

- Run the worker as a separately supervised process using the existing worker entry point.
- Alert on oldest pending event age, pending count, dead-letter count, repeated worker failures, and lease reclamation.
- Provide an audited operator CLI for replaying one dead-letter event; require actor and reason, and persist the replay audit in the same transaction as the requeue.
- Retain processed events for 30 days and replay audit records for 365 days. Delete in bounded batches; never prune PENDING, PROCESSING, or DEAD_LETTER events.
- Monitor OpenSearch bulk/index errors and database pool saturation.
- Keep search index credentials and database credentials restricted to the API/worker services that need them.

## Consequences

### Benefits

- PostgreSQL mutations and search synchronization intent are committed atomically.
- Temporary OpenSearch outages no longer cause lost synchronization work.
- Worker crashes and duplicate delivery are handled through leases and idempotent projections.
- No additional message broker is required for this workload.

### Trade-offs

- Search results are eventually consistent, not synchronously read-after-write consistent.
- The worker and outbox table add operational responsibilities.
- Dead-letter handling, retention, monitoring, and replay must be owned and documented.

## Verification required before acceptance

- Rollback test proves aggregate mutation and outbox event are atomic.
- Integration tests cover content, folder, and attachment create/update/delete.
- Worker tests cover lease recovery, duplicate delivery, retry backoff, dead-lettering, missing aggregates, tenant ownership, and OpenSearch failures.
- Multi-worker tests prove SKIP LOCKED prevents simultaneous claims of the same event.
- A process-kill test proves expired leases are reclaimed.
- End-to-end test proves an OpenSearch outage does not roll back a committed PostgreSQL mutation and the event is delivered after recovery.
- Graceful shutdown waits for an in-flight event projection before the worker exits.
- CI, migration deployment, and worker startup must pass before this ADR is accepted.
