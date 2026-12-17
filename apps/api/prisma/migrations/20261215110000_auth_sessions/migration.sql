BEGIN;

CREATE TABLE "AuthSession" (
    "id" TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "AuthSession_id_userId_key" ON "AuthSession"("id", "userId");
CREATE INDEX "AuthSession_userId_revokedAt_expiresAt_idx"
    ON "AuthSession"("userId", "revokedAt", "expiresAt");

-- Legacy refresh generations have no family linkage. Each existing refresh
-- record becomes its own session, preserving its current revocation state.
INSERT INTO "AuthSession" ("id", "userId", "userAgent", "expiresAt", "revokedAt", "createdAt", "lastSeenAt")
SELECT "id", "userId", "userAgent", "expiresAt", "revokedAt", "createdAt", "updatedAt"
FROM "RefreshToken";

ALTER TABLE "RefreshToken" ADD COLUMN "sessionId" TEXT;
UPDATE "RefreshToken" SET "sessionId" = "id";
ALTER TABLE "RefreshToken" ALTER COLUMN "sessionId" SET NOT NULL;
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_sessionId_userId_fkey"
    FOREIGN KEY ("sessionId", "userId") REFERENCES "AuthSession"("id", "userId")
    ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "RefreshToken_sessionId_idx" ON "RefreshToken"("sessionId");

COMMIT;
