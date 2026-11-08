# ADR 0023: Personal and organization workspace ownership

- Status: Proposed for review
- Date: 2026-11-09

## Context

The application has organization and workspace records, while existing content, folders and tags are owned directly by users. Treating organization membership as sufficient authorization would expose personal information and derived data across tenants.

## Decision

- A workspace has exactly one ownership mode: either an organization or a personal user.
- Every existing user receives a private personal workspace during the migration.
- Existing content, folders and tags are backfilled to that user's personal workspace. Their existing `userId` ownership is retained.
- Content, folders and tags have a required workspace foreign key after the backfill.
- Organization membership does not automatically grant access to personal workspaces.
- Organization-shared access is not enabled by this schema migration alone. Repository authorization, search/vector scoping, attachment workers and UI context must be implemented and tested before team sharing is released.

## Consequences

- Existing data remains in a private personal workspace without changing its owner.
- Workspace-aware authorization can now be enforced consistently at the persistence boundary.
- The migration fails if any existing content, folder or tag is not assigned to a personal workspace.
- Application writes must be updated to provide a valid workspace ID before this migration can be deployed to a live database. Deployment requires a coordinated API release and migration window.
