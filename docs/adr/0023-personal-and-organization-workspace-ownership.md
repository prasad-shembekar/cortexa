# ADR 0023: Personal and organization workspace ownership

- Status: Accepted for the personal-workspace foundation; organization content sharing remains deferred.
- Date: 2026-11-09

## Context

The application has organization and workspace records, while existing content, folders and tags are owned directly by users. Treating organization membership as sufficient authorization would expose personal information and derived data across tenants.

## Decision

- A workspace has exactly one ownership mode: either an organization or a personal user.
- Every existing user receives one private personal workspace during the migration.
- New users receive a private personal workspace in the same database transaction as user registration.
- Existing content, folders and tags are backfilled to that user's personal workspace. Their existing `userId` ownership is retained.
- Content, folders and tags have a required workspace foreign key after the backfill.
- Core content, folder, tag, block and content-history API operations resolve the authenticated user's personal workspace; clients cannot select a workspace by supplying an arbitrary identifier.
- Organization membership does not grant access to personal workspaces.
- Database guards reject records written to a personal workspace by a different user, reject writes to organization workspaces by non-members, and reject cross-workspace folder, parent-folder and content/tag relationships. Block parent relationships are also constrained to the same content document.
- Organization content sharing and active workspace selection are not enabled by this phase. Those capabilities require explicit workspace-context authorization and workspace-scoped attachments, processing workers, search, vectors, RAG and frontend state.

## Consequences

- Existing data remains in a private personal workspace without changing its user ownership.
- New users cannot be created without their corresponding personal workspace.
- Existing personal APIs remain backward compatible at the route level while gaining workspace isolation at the persistence boundary.
- Organization control-plane APIs continue to manage organizations and memberships, but do not expose personal content.
- The migration fails if any existing content, folder or tag is not assigned to a personal workspace or if existing relationships cross workspace boundaries.
- The database trigger layer is defense in depth; application authorization remains mandatory.
- Deployment requires a coordinated API release and migration window. Validate the migration against a recent production-like backup before production use.
