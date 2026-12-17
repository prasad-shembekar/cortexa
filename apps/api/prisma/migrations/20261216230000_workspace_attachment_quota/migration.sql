ALTER TABLE "ManagedObjectDeletion"
  ADD COLUMN "quotaWorkspaceId" TEXT,
  ADD COLUMN "reservedBytes" INTEGER;
ALTER TABLE "ManagedObjectDeletion"
  ADD CONSTRAINT "ManagedObjectDeletion_reservedBytes_check"
    CHECK (("quotaWorkspaceId" IS NULL AND "reservedBytes" IS NULL)
      OR ("quotaWorkspaceId" IS NOT NULL AND "reservedBytes" IS NOT NULL AND "reservedBytes" > 0));
CREATE INDEX "ManagedObjectDeletion_quotaWorkspaceId_idx" ON "ManagedObjectDeletion" ("quotaWorkspaceId");

CREATE TABLE "WorkspaceDocumentUsage" (
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  "jobs" INTEGER NOT NULL CHECK ("jobs" > 0),
  PRIMARY KEY ("workspaceId", "day")
);
