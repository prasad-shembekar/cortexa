BEGIN;
ALTER TABLE "User" ADD COLUMN "requiresEmailVerification" BOOLEAN NOT NULL DEFAULT false;
CREATE TYPE "AccountActionPurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD');
CREATE TABLE "AccountAction" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "email" TEXT NOT NULL,
  "purpose" "AccountActionPurpose" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "lastError" TEXT
);
CREATE UNIQUE INDEX "AccountAction_tokenHash_key" ON "AccountAction"("tokenHash");
CREATE UNIQUE INDEX "AccountAction_userId_purpose_key" ON "AccountAction"("userId", "purpose");
CREATE INDEX "AccountAction_availableAt_expiresAt_idx" ON "AccountAction"("availableAt", "expiresAt");
COMMIT;
