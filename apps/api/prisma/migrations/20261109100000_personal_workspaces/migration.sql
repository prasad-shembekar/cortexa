-- Introduce personal workspaces without moving existing user data into an organization.
-- Every existing user receives one private personal workspace; existing records are
-- backfilled to it while their userId ownership remains unchanged.

ALTER TABLE "Workspace"
  ALTER COLUMN "organizationId" DROP NOT NULL,
  ADD COLUMN "ownerUserId" TEXT;

ALTER TABLE "Content"
  ADD COLUMN "workspaceId" TEXT;

ALTER TABLE "Folder"
  ADD COLUMN "workspaceId" TEXT;

ALTER TABLE "Tag"
  ADD COLUMN "workspaceId" TEXT;

INSERT INTO "Workspace" (
  "id", "organizationId", "ownerUserId", "name", "slug", "isDefault", "createdAt", "updatedAt"
)
SELECT
  'personal-' || md5("id"),
  NULL,
  "id",
  'Personal',
  'personal',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User"
ON CONFLICT ("ownerUserId", "slug") DO NOTHING;

UPDATE "Content" AS content
SET "workspaceId" = workspace."id"
FROM "Workspace" AS workspace
WHERE workspace."ownerUserId" = content."userId"
  AND workspace."slug" = 'personal'
  AND content."workspaceId" IS NULL;

UPDATE "Folder" AS folder
SET "workspaceId" = workspace."id"
FROM "Workspace" AS workspace
WHERE workspace."ownerUserId" = folder."userId"
  AND workspace."slug" = 'personal'
  AND folder."workspaceId" IS NULL;

UPDATE "Tag" AS tag
SET "workspaceId" = workspace."id"
FROM "Workspace" AS workspace
WHERE workspace."ownerUserId" = tag."userId"
  AND workspace."slug" = 'personal'
  AND tag."workspaceId" IS NULL;

ALTER TABLE "Workspace"
  ADD CONSTRAINT "Workspace_ownerUserId_fkey"
    FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Workspace_exactly_one_owner_check"
    CHECK (("organizationId" IS NOT NULL)::int + ("ownerUserId" IS NOT NULL)::int = 1);

ALTER TABLE "Content"
  ADD CONSTRAINT "Content_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Folder"
  ADD CONSTRAINT "Folder_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Tag"
  ADD CONSTRAINT "Tag_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Workspace_ownerUserId_slug_key" ON "Workspace"("ownerUserId", "slug");
CREATE INDEX "Workspace_ownerUserId_isDefault_idx" ON "Workspace"("ownerUserId", "isDefault");
CREATE INDEX "Content_workspaceId_idx" ON "Content"("workspaceId");
CREATE INDEX "Folder_workspaceId_idx" ON "Folder"("workspaceId");
CREATE INDEX "Tag_workspaceId_idx" ON "Tag"("workspaceId");

-- Fail the migration if any pre-existing record was not assigned a private workspace.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Content" WHERE "workspaceId" IS NULL)
    OR EXISTS (SELECT 1 FROM "Folder" WHERE "workspaceId" IS NULL)
    OR EXISTS (SELECT 1 FROM "Tag" WHERE "workspaceId" IS NULL) THEN
    RAISE EXCEPTION 'Personal workspace backfill incomplete; refusing to continue';
  END IF;
END $$;

ALTER TABLE "Content" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Folder" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "Tag" ALTER COLUMN "workspaceId" SET NOT NULL;
