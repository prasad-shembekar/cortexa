CREATE TABLE "AssistantMemoryPreference" (
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "retentionDays" INTEGER NOT NULL DEFAULT 30 CHECK ("retentionDays" IN (7, 30, 90, 365)),
  PRIMARY KEY ("userId", "workspaceId")
);
CREATE INDEX "AssistantMemoryPreference_workspaceId_idx" ON "AssistantMemoryPreference" ("workspaceId");

CREATE TABLE "AssistantMemory" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "sourceContentId" TEXT,
  "text" TEXT NOT NULL CHECK (char_length("text") BETWEEN 1 AND 512),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantMemory_userId_workspaceId_fkey"
    FOREIGN KEY ("userId", "workspaceId") REFERENCES "AssistantMemoryPreference"("userId", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AssistantMemory_sourceContentId_workspaceId_fkey"
    FOREIGN KEY ("sourceContentId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AssistantMemory_userId_workspaceId_updatedAt_idx" ON "AssistantMemory" ("userId", "workspaceId", "updatedAt");
CREATE INDEX "AssistantMemory_expiresAt_idx" ON "AssistantMemory" ("expiresAt");
CREATE INDEX "AssistantMemory_sourceContentId_idx" ON "AssistantMemory" ("sourceContentId");
