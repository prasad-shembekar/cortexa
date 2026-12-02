BEGIN;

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

-- Required by the idempotent personal-workspace backfill below.
CREATE UNIQUE INDEX "Workspace_ownerUserId_slug_key" ON "Workspace"("ownerUserId", "slug");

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
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Folder"
  ADD CONSTRAINT "Folder_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tag"
  ADD CONSTRAINT "Tag_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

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

-- Validate legacy relationships before enforcing same-workspace references.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Content" content
    JOIN "Folder" folder ON folder."id" = content."folderId"
    WHERE content."workspaceId" <> folder."workspaceId"
  ) THEN
    RAISE EXCEPTION 'Content references a folder in a different workspace';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "Folder" child
    JOIN "Folder" parent ON parent."id" = child."parentFolderId"
    WHERE child."workspaceId" <> parent."workspaceId"
  ) THEN
    RAISE EXCEPTION 'Folder hierarchy crosses workspace boundaries';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "ContentTag" assignment
    JOIN "Content" content ON content."id" = assignment."contentId"
    JOIN "Tag" tag ON tag."id" = assignment."tagId"
    WHERE content."workspaceId" <> tag."workspaceId"
  ) THEN
    RAISE EXCEPTION 'Content tag assignment crosses workspace boundaries';
  END IF;
END $$;

-- Enforce that a personal workspace can only contain records owned by its user.
-- Organization workspaces require the writing user to be an active member.
CREATE OR REPLACE FUNCTION "enforce_workspace_membership"()
RETURNS trigger AS $$
DECLARE
  workspace_owner TEXT;
  workspace_organization TEXT;
BEGIN
  SELECT "ownerUserId", "organizationId"
    INTO workspace_owner, workspace_organization
    FROM "Workspace"
    WHERE "id" = NEW."workspaceId";

  IF workspace_owner IS NOT NULL THEN
    IF workspace_owner <> NEW."userId" THEN
      RAISE EXCEPTION 'User does not own the target personal workspace';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM "OrganizationMember"
    WHERE "organizationId" = workspace_organization
      AND "userId" = NEW."userId"
  ) THEN
    RAISE EXCEPTION 'User is not a member of the target organization workspace';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Content_workspace_membership_guard"
BEFORE INSERT OR UPDATE OF "workspaceId", "userId" ON "Content"
FOR EACH ROW EXECUTE FUNCTION "enforce_workspace_membership"();

CREATE TRIGGER "Folder_workspace_membership_guard"
BEFORE INSERT OR UPDATE OF "workspaceId", "userId" ON "Folder"
FOR EACH ROW EXECUTE FUNCTION "enforce_workspace_membership"();

CREATE TRIGGER "Tag_workspace_membership_guard"
BEFORE INSERT OR UPDATE OF "workspaceId", "userId" ON "Tag"
FOR EACH ROW EXECUTE FUNCTION "enforce_workspace_membership"();

-- A folder parent, content folder and content/tag pair must share one workspace.
CREATE OR REPLACE FUNCTION "enforce_content_folder_workspace"()
RETURNS trigger AS $$
BEGIN
  IF NEW."folderId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Folder"
    WHERE "id" = NEW."folderId" AND "workspaceId" = NEW."workspaceId"
  ) THEN
    RAISE EXCEPTION 'Content folder must belong to the same workspace';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Content_folder_workspace_guard"
BEFORE INSERT OR UPDATE OF "folderId", "workspaceId" ON "Content"
FOR EACH ROW EXECUTE FUNCTION "enforce_content_folder_workspace"();

CREATE OR REPLACE FUNCTION "enforce_folder_parent_workspace"()
RETURNS trigger AS $$
BEGIN
  IF NEW."parentFolderId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Folder"
    WHERE "id" = NEW."parentFolderId" AND "workspaceId" = NEW."workspaceId"
  ) THEN
    RAISE EXCEPTION 'Parent folder must belong to the same workspace';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Folder_parent_workspace_guard"
BEFORE INSERT OR UPDATE OF "parentFolderId", "workspaceId" ON "Folder"
FOR EACH ROW EXECUTE FUNCTION "enforce_folder_parent_workspace"();

CREATE OR REPLACE FUNCTION "enforce_content_tag_workspace"()
RETURNS trigger AS $$
DECLARE
  content_workspace TEXT;
  tag_workspace TEXT;
BEGIN
  SELECT "workspaceId" INTO content_workspace FROM "Content"
    WHERE "id" = NEW."contentId";
  SELECT "workspaceId" INTO tag_workspace FROM "Tag"
    WHERE "id" = NEW."tagId";

  IF content_workspace IS NULL OR tag_workspace IS NULL
    OR content_workspace <> tag_workspace THEN
    RAISE EXCEPTION 'Content and tag must belong to the same workspace';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ContentTag_workspace_guard"
BEFORE INSERT OR UPDATE OF "contentId", "tagId" ON "ContentTag"
FOR EACH ROW EXECUTE FUNCTION "enforce_content_tag_workspace"();


-- Blocks may only form hierarchies inside one content document. Enforce this
-- below the API layer so direct writes and future code paths cannot cross-link
-- blocks from otherwise isolated content records.
CREATE OR REPLACE FUNCTION "enforce_block_parent_content"()
RETURNS trigger AS $block$
BEGIN
  IF NEW."parentBlockId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "ContentBlock"
    WHERE "id" = NEW."parentBlockId"
      AND "contentId" = NEW."contentId"
  ) THEN
    RAISE EXCEPTION 'Parent block must belong to the same content';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW."contentId" IS DISTINCT FROM OLD."contentId"
      AND EXISTS (
        SELECT 1 FROM "ContentBlock"
        WHERE "parentBlockId" = OLD."id"
          AND "contentId" <> NEW."contentId"
      ) THEN
      RAISE EXCEPTION 'Cannot move a block while its children belong to another content';
    END IF;
  END IF;

  RETURN NEW;
END;
$block$ LANGUAGE plpgsql;

CREATE TRIGGER "ContentBlock_parent_content_guard"
BEFORE INSERT OR UPDATE OF "parentBlockId", "contentId" ON "ContentBlock"
FOR EACH ROW EXECUTE FUNCTION "enforce_block_parent_content"();

COMMIT;
