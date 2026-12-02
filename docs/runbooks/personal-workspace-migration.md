# Personal workspace migration and recovery runbook

**Scope:** Migration `20261109100000_personal_workspaces`  
**Status:** Draft; rehearse against a production-like database before release.

## Release prerequisites

- Take and verify an encrypted PostgreSQL backup.
- Confirm the deployed API release contains atomic personal-workspace provisioning for new registrations.
- Pause application writes during the migration window, or use a separately reviewed expand/backfill/contract rollout for a zero-downtime deployment.
- Confirm the database role can create indexes, constraints, trigger functions and triggers.
- Confirm the existing organization/workspace migration has been applied.
- Record current row counts for `User`, `Workspace`, `Content`, `Folder`, `Tag` and `ContentTag`.

## Preflight checks

Run these read-only checks before applying the migration:

```sql
SELECT COUNT(*) AS users_without_personal_workspace
FROM "User" u
WHERE NOT EXISTS (
  SELECT 1 FROM "Workspace" w
  WHERE w."ownerUserId" = u."id" AND w."slug" = 'personal'
);

SELECT COUNT(*) AS content_rows FROM "Content";
SELECT COUNT(*) AS folder_rows FROM "Folder";
SELECT COUNT(*) AS tag_rows FROM "Tag";
SELECT COUNT(*) AS tag_assignments FROM "ContentTag";
```

The migration creates a personal workspace for every existing user, backfills existing content/folders/tags, and fails if any row remains unassigned. It also fails if legacy folder, parent-folder or content/tag relationships cross workspace boundaries.

## Apply and verify

1. Apply the migration through the repository's normal Prisma migration deployment command.
2. Confirm the migration is recorded as applied.
3. Verify every user has exactly one personal workspace:

```sql
SELECT "ownerUserId", COUNT(*)
FROM "Workspace"
WHERE "ownerUserId" IS NOT NULL AND "slug" = 'personal'
GROUP BY "ownerUserId"
HAVING COUNT(*) <> 1;
```

4. Verify no core records are missing a workspace:

```sql
SELECT
  (SELECT COUNT(*) FROM "Content" WHERE "workspaceId" IS NULL) AS content_missing_workspace,
  (SELECT COUNT(*) FROM "Folder" WHERE "workspaceId" IS NULL) AS folders_missing_workspace,
  (SELECT COUNT(*) FROM "Tag" WHERE "workspaceId" IS NULL) AS tags_missing_workspace;
```

5. Verify personal ownership mismatches:

```sql
SELECT COUNT(*) AS invalid_personal_content
FROM "Content" c JOIN "Workspace" w ON w."id" = c."workspaceId"
WHERE w."ownerUserId" IS NOT NULL AND w."ownerUserId" <> c."userId";
```

6. Run API unit and integration tests, then exercise registration, content create/read/update/delete, folder hierarchy, tag assignment, block operations and content history.
7. Confirm attempts to use another user's personal workspace, cross-workspace relationships, and cross-content block parent relationships fail.
8. Verify search and document workers remain disabled for organization-shared data until the follow-on workspace-context work is released.

## Rollback and recovery

This migration changes the ownership model and installs database triggers. Do not attempt an ad-hoc rollback by dropping `workspaceId` columns or deleting personal workspaces after application writes have resumed.

If migration fails before commit, PostgreSQL rolls back the migration transaction; inspect the error, correct the data or migration, and retry only after a fresh backup.

If application validation fails after a successful migration:

- Stop writes and keep the workspace columns, foreign keys and backfilled rows intact.
- Roll back the application deployment to the previous compatible API only if that release can safely tolerate the added columns and constraints.
- If the previous application version cannot tolerate the new schema, deploy a forward-fix release; do not drop constraints to restore service.
- Restore the pre-migration backup only when the business owner approves the associated data-loss window and all post-backup writes can be reconciled.
- After recovery, re-run row-count, ownership and relationship checks and record the incident.

## Important release boundary

This migration establishes private personal workspaces and database-level tenant guards. It does not, by itself, make organization workspaces available for content sharing. Do not enable team content, attachment, search, vector or RAG access until the follow-on workspace-context and derived-data isolation work is implemented and verified.
