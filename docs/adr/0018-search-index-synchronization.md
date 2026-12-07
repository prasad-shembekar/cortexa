# ADR-0018: Search Index Synchronization Strategy

- **Status:** Accepted
- **Date:** 2026-08-22
- **Decision Type:** Architecture
- **Scope:** Search, Content, Folder, Attachment
- **Related ADR:** ADR-0017 OpenSearch Search Engine

---

# 1. Context

Cortexa uses PostgreSQL as the primary transactional database and OpenSearch as the search engine.

PostgreSQL is responsible for storing the authoritative state of application entities such as:

- Content
- Folder
- Attachment
- User

OpenSearch provides capabilities that are better suited for application-wide search, including:

- Full-text search
- Fuzzy matching
- Relevance scoring
- Entity filtering
- Search pagination
- Filename search
- Search across multiple entity types

Because OpenSearch contains a derived representation of PostgreSQL data, changes made to PostgreSQL must be reflected in the corresponding OpenSearch documents.

The system therefore requires a clear strategy for keeping the search index synchronized with the transactional database.

---

# 2. Problem

If PostgreSQL and OpenSearch are updated independently, the two systems can become inconsistent.

For example:

```text
PostgreSQL
    │
    └── Content exists
          │
          └── OpenSearch document missing

The application would then successfully retrieve the content from PostgreSQL while search would fail to return it.

Similarly:

PostgreSQL
    │
    └── Content deleted
          │
          └── OpenSearch document still exists

Search could then return a resource that no longer exists in the primary database.

The synchronization strategy therefore needs to define:

Which system is the source of truth.
When search indexing occurs.
How updates are handled.
How deletes are handled.
What happens when indexing fails.
How the index can be rebuilt.
3. Decision

PostgreSQL is the source of truth.

OpenSearch is a derived search index.

Application services are responsible for triggering search-index synchronization after successful database mutations.

The current synchronization model is:

Application Request
        │
        ▼
     Service
        │
        ▼
   Repository
        │
        ▼
   PostgreSQL
        │
        │ successful mutation
        ▼
 SearchIndexService
        │
        ▼
   OpenSearch

The database mutation is performed first.

Search indexing occurs only after the database operation succeeds.

4. Source of Truth

PostgreSQL owns the authoritative state of the application.

PostgreSQL
    │
    ├── Content
    ├── Folder
    ├── Attachment
    └── User

OpenSearch must never be treated as the authoritative source for entity state.

The application should continue to use PostgreSQL for operations requiring authoritative transactional data.

OpenSearch exists primarily to provide efficient search capabilities.

5. Create Synchronization

When a new searchable entity is created:

Create Request
      │
      ▼
Service
      │
      ▼
Repository
      │
      ▼
PostgreSQL CREATE
      │
      │ success
      ▼
SearchIndexService
      │
      ▼
OpenSearch INDEX

Example:

const content = await this.contentRepository.create(
  this.idService.generate(),
  userId,
  dto,
);

await this.searchIndexService.indexContent(content);

return content;

The search document is therefore created only after the PostgreSQL record has been successfully created.

6. Update Synchronization

When an entity changes:

Update Request
      │
      ▼
Service
      │
      ▼
Repository
      │
      ▼
PostgreSQL UPDATE
      │
      │ success
      ▼
SearchIndexService
      │
      ▼
OpenSearch INDEX / UPDATE

The latest entity representation is indexed again.

This keeps the OpenSearch document synchronized with the current PostgreSQL state.

Example:

const content = await this.contentRepository.update(
  userId,
  id,
  dto,
);

await this.searchIndexService.indexContent(content);

return content;
7. Delete Synchronization

When an entity is removed:

Delete Request
      │
      ▼
Service
      │
      ▼
PostgreSQL DELETE / SOFT DELETE
      │
      │ success
      ▼
SearchIndexService
      │
      ▼
OpenSearch DELETE

For entities using soft deletion, the search document must still be removed from the search index if the entity should no longer appear in search results.

Example:

const content = await this.contentRepository.remove(
  userId,
  id,
);

await this.searchIndexService.deleteContent(id);

return content;
8. Entity Synchronization Rules

The following entities currently participate in search indexing:

CONTENT
FOLDER
ATTACHMENT

Each entity has a corresponding indexing operation.

Content
   │
   ├── indexContent()
   └── deleteContent()

Folder
   │
   ├── indexFolder()
   └── deleteFolder()

Attachment
   │
   ├── indexAttachment()
   └── deleteAttachment()

This keeps entity-specific indexing logic inside the search indexing layer rather than duplicating OpenSearch implementation details across repositories.

9. Search Index Ownership

The application uses the following physical OpenSearch index:

`information-os` (legacy infrastructure identifier retained to preserve existing indexed documents; change only through an alias/reindex migration).

The index contains searchable representations of multiple entity types.

Each indexed document contains an entityType field.

Example:

{
  "entityType": "CONTENT",
  "entityId": "01...",
  "userId": "01..."
}

Possible entity types currently include:

CONTENT
FOLDER
ATTACHMENT

This allows a single search index to support multiple entity types while still allowing entity-specific filtering.

10. User Isolation

Search results must remain isolated by authenticated user.

Every search request applies a user filter:

userId = authenticatedUserId

Therefore:

User A
   │
   └── Search
         │
         └── Only User A documents

User B
   │
   └── Search
         │
         └── Only User B documents

The search layer must never return another user's indexed documents.

User ownership therefore remains an explicit part of the search document and query filtering strategy.

11. Failure Model

The current implementation performs database persistence before search synchronization.

Therefore:

PostgreSQL success
        │
        ▼
Search indexing
        │
        ├── success → synchronized
        │
        └── failure → database remains authoritative

A search-index failure must not change the fact that PostgreSQL contains the successfully persisted entity.

This means temporary divergence can occur:

PostgreSQL
    │
    └── correct state

OpenSearch
    │
    └── temporarily stale state

The system must therefore provide a mechanism to restore synchronization.

12. Index Rebuild

Because OpenSearch is derived data, the search index must be rebuildable from PostgreSQL.

The rebuild process is conceptually:

PostgreSQL
    │
    ▼
Read searchable entities
    │
    ▼
Transform entities into search documents
    │
    ▼
OpenSearch
    │
    ▼
Rebuilt information-os index

A rebuild endpoint/service is used to reconstruct the search index.

The successful rebuild response is:

Search index rebuilt successfully

This capability is important because OpenSearch data should always be considered reconstructible from the primary database.

13. Why Database Events Are Not Used Yet

The current MVP does not introduce a distributed event-driven synchronization system.

We intentionally avoid adding:

Kafka
RabbitMQ
Redis Streams
CDC
Outbox pattern
Background worker infrastructure

for the initial implementation.

The current application uses explicit service-level synchronization:

Repository mutation
        ↓
Service
        ↓
SearchIndexService

This keeps the architecture simple while the system is still in the MVP stage.

14. Why This Is Acceptable for MVP

The current system is intentionally designed around simplicity.

The MVP needs:

Reliable PostgreSQL persistence
Search functionality
Search synchronization
Clear ownership boundaries
Rebuild capability
Testability

Introducing distributed messaging before it is required would increase:

Infrastructure complexity
Operational cost
Failure modes
Debugging complexity
Development time

The current synchronous indexing approach is therefore considered appropriate for MVP.

15. Future Evolution

As Cortexa grows, search synchronization may evolve toward asynchronous processing.

A possible future architecture is:

Application
     │
     ▼
PostgreSQL
     │
     ▼
Outbox / Domain Event
     │
     ▼
Queue / Event Bus
     │
     ▼
Search Worker
     │
     ▼
OpenSearch

Potential future technologies include:

Redis
Redis Streams
Kafka
RabbitMQ
PostgreSQL Outbox Pattern
Background Workers
Change Data Capture

The future mechanism should be introduced only when scale, reliability, or operational requirements justify the additional complexity.

16. Consistency Model

The current system follows an eventually consistent derived-index model.

PostgreSQL is strongly authoritative.

OpenSearch may temporarily lag behind PostgreSQL when indexing fails or is delayed.

Therefore:

Database Consistency
        +
Derived Search Consistency

are treated as separate concerns.

The application does not consider an OpenSearch document to be authoritative application state.

17. Testing Requirements

Search synchronization must be tested as part of service behavior.

For mutation operations, tests should verify both:

The repository operation occurred.
The corresponding search-index operation occurred.

Examples:

create
    → repository.create()
    → searchIndexService.indexContent()

update
    → repository.update()
    → searchIndexService.indexContent()

archive
    → repository.archive()
    → searchIndexService.indexContent()

restore
    → repository.restore()
    → searchIndexService.indexContent()

favorite
    → repository.favorite()
    → searchIndexService.indexContent()

move
    → repository.move()
    → searchIndexService.indexContent()

duplicate
    → repository.duplicate()
    → searchIndexService.indexContent()

remove
    → repository.remove()
    → searchIndexService.deleteContent()

The same principle applies to folders and attachments.

18. Operational Recovery

If OpenSearch becomes unavailable or the index becomes inconsistent:

PostgreSQL
    │
    │ remains authoritative
    ▼
Search Index Rebuild
    │
    ▼
OpenSearch

The recovery strategy is therefore based on rebuilding derived search data rather than attempting to manually repair individual documents indefinitely.

19. Security Considerations

Search synchronization must preserve the same ownership boundaries as the primary database.

Indexed documents must contain sufficient ownership information to enforce:

authenticated user
        ↓
userId filter
        ↓
search results

Search queries must always apply user isolation.

Entity-type filtering must also be applied when requested.

The search index must not become an alternate path around application authorization.

20. Performance Considerations

The current MVP performs search indexing synchronously after successful database mutation.

Advantages:

Simple implementation
Easy debugging
Immediate search availability
Predictable behavior
No queue infrastructure required

Trade-off:

Database mutation requests may take longer because indexing occurs in the request flow.

If indexing latency becomes significant, indexing can later move to asynchronous workers without changing PostgreSQL's role as the source of truth.

21. Architectural Boundary

The architecture intentionally separates:

Transactional Persistence
        │
        ▼
Content / Folder / Attachment Repository
        │
        ▼
PostgreSQL

from:

Search Representation
        │
        ▼
SearchIndexService
        │
        ▼
OpenSearch

Repositories do not contain OpenSearch implementation details.

Business services coordinate domain mutation and search synchronization.

The OpenSearch client remains encapsulated by the search infrastructure.

22. Consequences
Positive Consequences
PostgreSQL remains the single source of truth.
Search infrastructure can evolve independently.
Search failures do not invalidate database state.
Search index can be rebuilt.
Entity synchronization logic is centralized.
MVP infrastructure remains simple.
User isolation is explicit.
Future asynchronous processing remains possible.
Negative Consequences
OpenSearch can temporarily become stale.
Synchronous indexing increases request latency.
A failed index operation requires recovery/rebuild.
Distributed consistency is not solved completely at the MVP stage.

These trade-offs are accepted for the current MVP.

23. Decision Summary

Cortexa uses the following synchronization strategy:

                 ┌────────────────────┐
                 │     Application    │
                 └─────────┬──────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │   Service   │
                    └──────┬──────┘
                           │
                 ┌─────────┴─────────┐
                 │                   │
                 ▼                   │
          ┌─────────────┐            │
          │ Repository  │            │
          └──────┬──────┘            │
                 │                   │
                 ▼                   │
          ┌─────────────┐            │
          │ PostgreSQL  │            │
          │   SOURCE    │            │
          │  OF TRUTH   │            │
          └─────────────┘            │
                                     │
                              successful
                              mutation
                                     │
                                     ▼
                          ┌──────────────────┐
                          │SearchIndexService│
                          └────────┬─────────┘
                                   │
                                   ▼
                          ┌──────────────────┐
                          │   OpenSearch     │
                          │ DERIVED INDEX    │
                          └──────────────────┘

The key architectural rule is:

PostgreSQL owns truth. OpenSearch owns search.

OpenSearch is derived data and must always be rebuildable from PostgreSQL.

24. Status

Accepted for MVP.

This decision should be revisited when:

Search indexing latency becomes significant.
Search volume increases substantially.
Multiple backend instances require stronger delivery guarantees.
Search indexing failures become operationally significant.
Background workers are introduced.
Event-driven architecture becomes justified.

Until then, explicit service-level synchronization provides the desired balance between reliability, simplicity, and maintainability.
```
