# 02 — Distributed Systems: Consistency, Events and Concurrency

> Distributed systems fail in ordinary ways: messages are delayed, duplicated, reordered or lost; processes crash; and two valid operations can conflict.

## 1. The simple mental model

Information OS may use multiple systems for different jobs:

- PostgreSQL stores authoritative business data.
- OpenSearch provides a search-optimized projection.
- Redis supports queues, caching and coordination.
- Workers process background tasks.

These systems do not update atomically as one giant database transaction.

```text
             PostgreSQL
           Source of truth
                  |
             Outbox event
                  |
                  v
               Queue
                  |
                  v
                Worker
                  |
                  v
             OpenSearch
          Search projection
```

## 2. Consistency models

| Model | Meaning | Example |
|---|---|---|
| Strong consistency | Reads obey a defined up-to-date consistency guarantee | Read current permission from the authoritative database |
| Eventual consistency | Replicas or projections converge after updates propagate | Search index catches up after a document edit |
| Read-your-writes | A caller can observe their own successful write | User sees a note they just created |
| Causal consistency | Related operations preserve their dependency order | Document creation is observed before its indexing event |

**Important:** Eventual consistency may be acceptable for search freshness. It must not silently grant access after a permission has been revoked.

## 3. Source of truth and CQRS

CQRS means Command Query Responsibility Segregation.

- **Command side:** validates and changes authoritative business state.
- **Query side:** serves read-optimized representations.

For Information OS:

- PostgreSQL is authoritative for document and permission state.
- OpenSearch is a derived search projection.
- Search results are candidates, not proof of authorization.

Do not let a stale search index override current permission policy.

## 4. The dual-write problem

Consider:

```ts
await database.revokePermission(documentId, userId);
await queue.add('sync-search-permissions', { documentId });
```

What if the database commits, then Redis is unavailable?

The permission changes, but no job is queued. The search projection may remain stale indefinitely.

This is the **dual-write problem**: two independent systems must be updated, but there is no atomic transaction covering both.

## 5. Transactional outbox

Write the business change and an event record in the same database transaction.

```text
One PostgreSQL transaction
  |
  +-- Update permission state
  |
  +-- Increment permission version
  |
  +-- Insert outbox event
  |
  +-- Insert audit record
  |
  +-- COMMIT
```

A separate publisher reads pending outbox rows and sends them to the queue.

If the database transaction rolls back, neither the business change nor the outbox event remains committed. If the queue is unavailable, the outbox record remains available for retry.

The outbox provides reliable event intent; it does not make downstream processing instantaneous or exactly once.

## 6. Delivery semantics

| Delivery model | Meaning | Consequence |
|---|---|---|
| At-most-once | A message is delivered zero or one time | It may be lost |
| At-least-once | A message is retried until acknowledged according to policy | Duplicates are possible |
| Exactly-once effect | Repeated delivery has one intended business effect | Requires careful idempotency and transactional design |

In practice, design consumers to tolerate at-least-once delivery. Do not assume a worker executes an event exactly once.

## 7. Idempotency

An operation is idempotent when repeating it has the same final effect as applying it once.

[
f(f(x)) = f(x)
]

Example: setting a search document to the latest desired permission state is safer than blindly applying a repeated incremental change.

Useful techniques:

- Stable event IDs.
- Unique constraints for processed-event records.
- Idempotent state-setting operations.
- Atomic deduplication with the consumer's database side effects.
- Safe retries and observable failure handling.

A deduplication check by itself is insufficient if the worker can crash between recording completion and performing the side effect.

## 8. Event ordering and versioning

Events can arrive out of order.

Example:

| Event | Version | State |
|---|---:|---|
| Permission changed | 5 | Bob revoked |
| Permission changed | 6 | Bob restored |

If version 6 is applied first and version 5 arrives later, the old event must not overwrite newer state.

Use an authoritative monotonic version and apply updates conditionally.

Conceptual rule:

```text
Apply incoming state only if
incomingVersion > storedVersion
```

The comparison and update must be atomic. A separate read followed by a write can race with another worker.

OpenSearch supports version-aware update mechanisms, but version semantics, retries and equal-version behavior must be designed deliberately.

### Ordering scope

You rarely need to serialize every event in the entire platform. You may need ordering per aggregate, such as one document or one permission record.

Partitioning work by aggregate ID can help, but queue concurrency and worker behavior must actually preserve the required ordering.

## 9. Concurrency: the lost update problem

Two administrators read version 10.

- Admin A changes Bob's permission.
- Admin B changes Charlie's permission.
- Both try to save a replacement based on version 10.

Without conflict detection, the later write can erase the earlier one. This is a **lost update**.

### Optimistic concurrency control (OCC)

Assume conflicts are uncommon. Update only if the version is still the expected version.

```sql
UPDATE document_permissions
SET
  allowed = false,
  version = version + 1
WHERE document_id = $1
  AND version = $2;
```

If zero rows are updated, the record changed since it was read. Reload, retry safely or return a conflict such as HTTP 409.

The version predicate and update must be one atomic database operation.

### Pessimistic locking

Lock the row while the transaction makes a decision:

```sql
BEGIN;

SELECT *
FROM document_permissions
WHERE document_id = $1
FOR UPDATE;

-- Validate and update.

COMMIT;
```

Competing transactions wait for the lock.

Use locks when conflicts are frequent or a business operation needs serialization. Keep transactions short and manage deadlocks, lock ordering and contention.

## 10. Transactions and ACID

| ACID property | Meaning |
|---|---|
| Atomicity | All writes in a transaction commit or roll back together |
| Consistency | Database invariants and constraints remain valid |
| Isolation | Concurrent transactions are controlled according to the isolation level |
| Durability | Committed data survives supported failures |

Use a transaction when related database writes must succeed or fail together, such as permission update + outbox insert + audit record.

A transaction does not automatically solve:
- Queue delivery.
- Search synchronization.
- All concurrency anomalies.
- Authorization races across external services.

## 11. TOCTOU: check versus use

TOCTOU means Time Of Check to Time Of Use.

```text
T1: Check Bob can read document -> allowed
T2: Alice revokes Bob
T3: API returns sensitive document
```

The permission may change between the check and the protected action.

For sensitive operations:
- Define the required revocation guarantee.
- Use suitable transaction and isolation semantics for database work.
- Scope mutations with authorization predicates.
- Revalidate before releasing sensitive content when needed.
- Avoid long-lived cached grants.
- Fail closed if authorization cannot be established.

A transaction alone does not guarantee every desired revocation behavior. Isolation level and operation ordering matter.

## 12. Failure-handling checklist

| Failure | Design response |
|---|---|
| Queue unavailable | Keep outbox event for retry |
| Duplicate event | Idempotent consumer |
| Older event arrives late | Version check / ordering |
| Worker crashes | Retry safely |
| OpenSearch unavailable | Keep authoritative state safe; retry projection |
| Permission projection stale | Validate against authoritative permissions |
| Concurrent updates | OCC or appropriate locking |
| Poison event repeatedly fails | Dead-letter handling, alert and repair path |

A reconciliation process can compare authoritative versions with indexed versions and repair discrepancies.

## 13. CTO trade-offs

- Synchronous indexing reduces propagation delay but couples user requests to search availability.
- Asynchronous indexing improves decoupling but introduces lag and retry operations.
- OCC avoids long locks but may require retries or conflict UX.
- Pessimistic locks serialize work but can reduce throughput.
- Fine-grained versions reduce unrelated conflicts but add schema and logic complexity.
- Stronger consistency can increase latency and reduce availability during failures.

Choose the simplest guarantee that satisfies the business and security requirement.

## 14. Quick glossary

- **CQRS:** Separate command/write responsibilities from query/read models.
- **Outbox:** Durable event record written in the same transaction as business state.
- **Idempotency:** Repeating an operation does not change its final effect.
- **At-least-once:** Delivery may repeat; consumers must tolerate duplicates.
- **Versioning:** A monotonic revision used to identify newer state.
- **Lost update:** One concurrent write silently overwrites another.
- **OCC:** Detect conflicts using versions at write time.
- **Pessimistic lock:** Lock data while a transaction works with it.
- **TOCTOU:** State changes between validation and use.
- **Reconciliation:** Compare systems and repair divergence.

## 15. CTO self-check

1. Why can PostgreSQL and OpenSearch disagree temporarily?
2. What failure does the transactional outbox prevent?
3. Why should consumers expect duplicate events?
4. How does a version prevent an old event overwriting a new one?
5. What does an OCC update returning zero rows mean?
6. When would a database lock be justified?
7. Why doesn't a database transaction make a queue update atomic?
8. Why is stale permission data a security problem?

**Design principle to remember:** Assume distributed messages can be delayed, duplicated, reordered or retried. Make state transitions version-aware, consumers idempotent, and authorization independent of stale projections.
