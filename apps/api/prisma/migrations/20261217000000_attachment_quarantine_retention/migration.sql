ALTER TABLE "Attachment"
  ADD COLUMN "quarantinedAt" TIMESTAMP(3),
  ADD COLUMN "quarantineCleanupAt" TIMESTAMP(3);

UPDATE "Attachment"
SET "quarantinedAt" = "updatedAt"
WHERE "scanState" = 'QUARANTINED';

CREATE INDEX "Attachment_quarantine_retention_idx" ON "Attachment" ("quarantinedAt", "id")
WHERE "scanState" = 'QUARANTINED' AND "quarantineCleanupAt" IS NULL;
