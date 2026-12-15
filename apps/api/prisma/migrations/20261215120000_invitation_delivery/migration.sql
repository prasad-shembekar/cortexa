BEGIN;
CREATE TYPE "InvitationMailStatus" AS ENUM ('MANUAL', 'QUEUED', 'SENDING', 'SENT', 'FAILED');
ALTER TABLE "OrganizationInvitation"
    ADD COLUMN "mailStatus" "InvitationMailStatus" NOT NULL DEFAULT 'MANUAL',
    ADD COLUMN "mailAttempts" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "mailAvailableAt" TIMESTAMP(3),
    ADD COLUMN "mailError" TEXT;
CREATE INDEX "OrganizationInvitation_mailStatus_mailAvailableAt_idx"
    ON "OrganizationInvitation"("mailStatus", "mailAvailableAt");
COMMIT;
