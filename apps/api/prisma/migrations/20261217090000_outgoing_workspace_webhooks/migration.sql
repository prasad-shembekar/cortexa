CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'SENDING', 'DELIVERED', 'FAILED', 'CANCELLED');
CREATE UNIQUE INDEX "WorkspaceActivity_id_workspaceId_key" ON "WorkspaceActivity" ("id", "workspaceId");

CREATE TABLE "WebhookEndpoint" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "label" TEXT NOT NULL,
  "host" TEXT NOT NULL,
  "encryptedConfig" TEXT,
  "eventKinds" "WorkspaceActivityKind"[] NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "lastDeliveredAt" TIMESTAMP(3),
  "lastFailureAt" TIMESTAMP(3),
  CONSTRAINT "WebhookEndpoint_revoke_check" CHECK ("revokedAt" IS NULL OR "encryptedConfig" IS NULL)
);
CREATE UNIQUE INDEX "WebhookEndpoint_id_workspaceId_key" ON "WebhookEndpoint" ("id", "workspaceId");
CREATE INDEX "WebhookEndpoint_workspaceId_idx" ON "WebhookEndpoint" ("workspaceId");

CREATE TABLE "WebhookDelivery" (
  "id" TEXT PRIMARY KEY,
  "endpointId" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "statusCode" INTEGER,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "WebhookDelivery_endpointId_workspaceId_fkey"
    FOREIGN KEY ("endpointId", "workspaceId") REFERENCES "WebhookEndpoint"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WebhookDelivery_eventId_workspaceId_fkey"
    FOREIGN KEY ("eventId", "workspaceId") REFERENCES "WorkspaceActivity"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WebhookDelivery_endpointId_eventId_key" ON "WebhookDelivery" ("endpointId", "eventId");
CREATE INDEX "WebhookDelivery_eventId_workspaceId_idx" ON "WebhookDelivery" ("eventId", "workspaceId");
CREATE INDEX "WebhookDelivery_status_availableAt_idx" ON "WebhookDelivery" ("status", "availableAt");
