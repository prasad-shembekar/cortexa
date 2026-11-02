# Phase 4 — Core Product Completeness

## Product objective

Make the existing information lifecycle usable end-to-end in the web application: create, inspect, edit, organize, favorite, archive, restore, duplicate and delete information. Connect the existing block domain to a practical document editing surface, and complete the supporting folder and tag workflows.

## Architecture walkthrough

The web client calls the versioned NestJS API through the shared `apiRequest` client. The API authenticates the request, derives the user identity from the JWT, validates DTOs, and delegates to domain services and repositories. Repositories enforce ownership at the data boundary. PostgreSQL stores content metadata, hierarchical blocks, folders, tags and their relationships.

Content metadata and document body are separate concepts:
- `Content.description` remains short descriptive metadata.
- `ContentBlock` records hold the structured body.
- Attachments remain separate binary objects referenced by attachment metadata.

## Important design decisions

1. Keep the modular monolith. These workflows do not justify microservices.
2. Reuse existing authenticated API contracts instead of duplicating domain logic in the browser.
3. Treat ownership checks as mandatory for every identifier supplied by a client.
4. Keep document body in blocks; do not overload the short description field.
5. Prefer explicit save/error states over silent optimistic persistence.
6. Reordering is a server operation and must be recoverable if the request fails.

## Failure modes to reason about

- A request can succeed on the server while the browser loses the response. Reload authoritative state before retrying destructive or ordering operations.
- Concurrent edits can overwrite each other without version or conflict detection. The current block model does not provide optimistic concurrency tokens; this is a known limitation to address before collaborative editing.
- Folder and tag identifiers are untrusted input. Verify ownership server-side.
- A block hierarchy must remain acyclic. Validate parent relationships in the service/repository layer, not only in UI code.
- Empty, loading and error states are part of the product contract, not decoration.

## CTO learning outcomes

By the end of this phase, be able to explain:
- Why content metadata, structured blocks and attachments are separate aggregates.
- How API validation, authentication and object-level authorization work together.
- Why a modular monolith is the appropriate current deployment boundary.
- How ordering, concurrent writes and retry behavior affect data integrity.
- What evidence is required before releasing a CRUD workflow.
- Why accessibility, recoverable errors and regression coverage are product quality requirements.

## Release evidence

Record actual lint, typecheck, build, unit, integration, browser and CI results in the PR. Do not mark a check as passed unless it ran against the final commit. Local browser testing remains part of the release checklist.
