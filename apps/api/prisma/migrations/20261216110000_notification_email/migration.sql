BEGIN;
ALTER TABLE "User" ADD COLUMN "notificationEmailEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Notification"
  ADD COLUMN "emailAvailableAt" TIMESTAMP(3),
  ADD COLUMN "emailSentAt" TIMESTAMP(3),
  ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "emailLastError" TEXT;
CREATE INDEX "Notification_emailAvailableAt_idx" ON "Notification"("emailAvailableAt");
COMMIT;
