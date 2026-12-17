ALTER TABLE "Organization" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Workspace" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';

WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (
    PARTITION BY "organizationId"
    ORDER BY "isDefault" DESC, "createdAt", "id"
  ) AS position
  FROM "Workspace"
  WHERE "organizationId" IS NOT NULL
)
UPDATE "Workspace" workspace
SET "isDefault" = ranked.position = 1
FROM ranked
WHERE workspace."id" = ranked."id"
  AND workspace."isDefault" IS DISTINCT FROM (ranked.position = 1);

CREATE UNIQUE INDEX "Workspace_one_default_per_organization"
ON "Workspace" ("organizationId")
WHERE "organizationId" IS NOT NULL AND "isDefault";
