CREATE TYPE "WorkspaceIntegrationProvider" AS ENUM ('GITHUB', 'NOTION');
CREATE TYPE "WorkspaceIntegrationStatus" AS ENUM ('QUEUED', 'RUNNING', 'HEALTHY', 'DEGRADED', 'DISCONNECTED');

CREATE TABLE "WorkspaceIntegration" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "contentId" TEXT,
  "provider" "WorkspaceIntegrationProvider" NOT NULL,
  "target" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "encryptedToken" TEXT,
  "status" "WorkspaceIntegrationStatus" NOT NULL DEFAULT 'QUEUED',
  "lease" TEXT,
  "leaseExpiresAt" TIMESTAMP(3),
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSyncAt" TIMESTAMP(3),
  "lastFailureAt" TIMESTAMP(3),
  "lastError" TEXT,
  "revision" TEXT,
  "successfulSyncs" INTEGER NOT NULL DEFAULT 0,
  "failedSyncs" INTEGER NOT NULL DEFAULT 0,
  "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "WorkspaceIntegration_contentId_workspaceId_fkey"
    FOREIGN KEY ("contentId", "workspaceId") REFERENCES "Content"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkspaceIntegration_disconnect_check" CHECK (
    ("status" = 'DISCONNECTED' AND "encryptedToken" IS NULL)
    OR ("status" <> 'DISCONNECTED' AND "encryptedToken" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "WorkspaceIntegration_workspaceId_provider_target_key" ON "WorkspaceIntegration" ("workspaceId", "provider", "target");
CREATE INDEX "WorkspaceIntegration_contentId_workspaceId_idx" ON "WorkspaceIntegration" ("contentId", "workspaceId");
CREATE INDEX "WorkspaceIntegration_createdById_idx" ON "WorkspaceIntegration" ("createdById");
CREATE INDEX "WorkspaceIntegration_status_availableAt_idx" ON "WorkspaceIntegration" ("status", "availableAt");
