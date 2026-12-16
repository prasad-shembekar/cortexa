BEGIN;
CREATE UNIQUE INDEX "Content_id_workspaceId_key" ON "Content"("id", "workspaceId");
ALTER TABLE "Notification"
  ADD COLUMN "workspaceId" TEXT,
  ADD COLUMN "contentId" TEXT,
  ADD COLUMN "dedupeKey" TEXT,
  ADD CONSTRAINT "Notification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Notification_contentId_workspaceId_fkey" FOREIGN KEY ("contentId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Notification_workspace_target_pair_check" CHECK (("workspaceId" IS NULL) = ("contentId" IS NULL));
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_workspaceId_contentId_idx" ON "Notification"("workspaceId", "contentId");
COMMIT;
