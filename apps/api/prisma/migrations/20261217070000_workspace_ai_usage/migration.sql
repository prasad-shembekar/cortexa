CREATE TYPE "AiUsageKind" AS ENUM ('CHAT', 'EMBEDDING');
CREATE TABLE "AiUsageEvent" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" "AiUsageKind" NOT NULL,
  "inputTokens" INTEGER NOT NULL CHECK ("inputTokens" >= 0),
  "outputTokens" INTEGER NOT NULL CHECK ("outputTokens" >= 0),
  "costMicroUsd" BIGINT NOT NULL CHECK ("costMicroUsd" >= 0),
  "estimated" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settledAt" TIMESTAMP(3)
);
CREATE INDEX "AiUsageEvent_workspaceId_createdAt_idx" ON "AiUsageEvent" ("workspaceId", "createdAt");
