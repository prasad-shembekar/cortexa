CREATE TYPE "WorkspaceApiScope" AS ENUM ('CONTENT_READ', 'CONTENT_WRITE', 'SEARCH_READ');
CREATE TABLE "WorkspaceApiKey" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "label" TEXT NOT NULL,
  "digest" TEXT NOT NULL,
  "scopes" "WorkspaceApiScope"[] NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "lastUsedAt" TIMESTAMP(3),
  "requests" BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT "WorkspaceApiKey_label_check" CHECK (char_length("label") BETWEEN 2 AND 80),
  CONSTRAINT "WorkspaceApiKey_digest_check" CHECK ("digest" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "WorkspaceApiKey_scopes_check" CHECK (cardinality("scopes") BETWEEN 1 AND 3),
  CONSTRAINT "WorkspaceApiKey_expiration_check" CHECK ("expiresAt" > "createdAt")
);
CREATE INDEX "WorkspaceApiKey_workspaceId_createdAt_idx" ON "WorkspaceApiKey" ("workspaceId", "createdAt");
CREATE INDEX "WorkspaceApiKey_createdById_idx" ON "WorkspaceApiKey" ("createdById");

CREATE TABLE "WorkspaceApiKeyDailyUsage" (
  "keyId" TEXT NOT NULL REFERENCES "WorkspaceApiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  "requests" INTEGER NOT NULL CHECK ("requests" > 0),
  PRIMARY KEY ("keyId", "day")
);
