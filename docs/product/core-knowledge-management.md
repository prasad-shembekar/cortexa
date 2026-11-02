# Core knowledge management — lifecycle contract

## Scope

This milestone completes the recoverable lifecycle for user-owned information and folders. PostgreSQL remains authoritative; OpenSearch is updated through the transactional search outbox.

## Lifecycle

- Active records have `deletedAt = null` and are returned by normal detail/list APIs.
- Soft deletion sets `deletedAt` and appends a DELETE search-outbox event in the same database transaction.
- Trash endpoints return only records owned by the authenticated user with `deletedAt != null`, newest deletion first, with bounded pagination.
- Restore is allowed only for an owned record that is currently deleted. It clears `deletedAt` and appends an UPSERT event in the same transaction.
- A deleted record is not accessible through the normal detail endpoint until restored.
- Trash does not expose permanent deletion. Attachments may reference external object storage; permanent deletion must wait for a separately designed retention and object-cleanup workflow.

## API

- `GET /api/v1/content/trash?page=1&limit=50`
- `POST /api/v1/content/:id/restore-deleted`
- `GET /api/v1/folders/trash?page=1&limit=50`
- `POST /api/v1/folders/:id/restore-deleted`

All routes require authentication. Repository predicates include the authenticated user ID; identifiers supplied by the client never establish ownership.

## Search consistency

Deletion and restoration write outbox events transactionally with the PostgreSQL mutation. The worker reconciles the latest aggregate state, so restored content/folders are re-indexed without relying on request-time OpenSearch availability.

## UX

The authenticated Trash view combines deleted content and folders, sorts by deletion timestamp, paginates each resource collection, and provides a restore action. It never offers irreversible deletion.

## Acceptance tests

- Active detail endpoints hide soft-deleted records.
- Trash lists only the authenticated user's deleted records.
- Restore rejects missing, active, or foreign-owned records.
- Restore clears deletion state and creates an UPSERT outbox event atomically.
- Browser navigation exposes Trash and the empty/loading/error states are accessible.
