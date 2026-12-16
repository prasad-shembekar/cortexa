ALTER TYPE "WorkspaceActivityKind" ADD VALUE 'CONTENT_LINKED';
ALTER TYPE "WorkspaceActivityKind" ADD VALUE 'CONTENT_UNLINKED';

CREATE TABLE "ContentLink" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentLink_distinct_endpoints" CHECK ("sourceId" <> "targetId"),
  CONSTRAINT "ContentLink_sourceId_workspaceId_fkey"
    FOREIGN KEY ("sourceId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContentLink_targetId_workspaceId_fkey"
    FOREIGN KEY ("targetId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ContentLink_sourceId_targetId_key" ON "ContentLink"("sourceId", "targetId");
CREATE INDEX "ContentLink_sourceId_workspaceId_createdAt_id_idx" ON "ContentLink"("sourceId", "workspaceId", "createdAt", "id");
CREATE INDEX "ContentLink_targetId_workspaceId_createdAt_id_idx" ON "ContentLink"("targetId", "workspaceId", "createdAt", "id");
