# ADR 0023: Personal and organization workspace ownership

- Status: Accepted for personal and organization workspace ownership.
- Date: 2026-11-09

## Context

The application has organization and workspace records, while existing content, folders and tags are owned directly by users. Treating organization membership as sufficient authorization would expose personal information and derived data across tenants.

## Decision

- A workspace has exactly one ownership mode: either an organization or a personal user.
- Every existing user receives one private personal workspace during the migration.
- New users receive a private personal workspace in the same database transaction as user registration.
- Existing content, folders and tags are backfilled to that user's personal workspace. Their existing `userId` ownership is retained.
- Content, folders and tags have a required workspace foreign key after the backfill.
- Requests without an active team selection use the authenticated user's personal workspace. The workspace header selects an organization workspace after authentication and membership verification. Authorization predicates use workspace membership and keep the actor separate from the resource creator.
- Organization membership does not grant access to personal workspaces.
- Database guards reject records written to a personal workspace by a different user, reject writes to organization workspaces by non-members, and reject cross-workspace folder, parent-folder and content/tag relationships. Block parent relationships are also constrained to the same content document.
- Owners, admins and members can collaborate on knowledge inside their organization's workspaces. Organization management retains its existing role checks. Comment changes remain author-scoped.
- Attachments and chunks inherit workspace scope from content. The workers index canonical content and attachment state. OpenSearch team projections carry a workspace key and are excluded from legacy personal search. Vector retrieval joins PostgreSQL content, attachments and workspace membership.

## Consequences

- Existing data remains in a private personal workspace without changing its user ownership.
- New users cannot be created without their corresponding personal workspace.
- Existing personal APIs remain backward compatible at the route level while gaining workspace isolation at the persistence boundary.
- Organization control-plane APIs continue to manage organizations and memberships. Private personal content stays scoped to its owner.
- The migration fails if any existing content, folder or tag is not assigned to a personal workspace or if existing relationships cross workspace boundaries.
- The database trigger layer is defense in depth; application authorization remains mandatory.
- Deployment requires a coordinated API release and migration window. Validate the migration against a recent production-like backup before production use.
- Deploy the API and search worker together before enabling the workspace selector. Initialize the OpenSearch mapping before indexing team resources. Keep the R2 bucket private and route user downloads through the authorized API.
