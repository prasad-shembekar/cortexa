BEGIN;
CREATE TYPE "AttachmentScanState" AS ENUM ('PENDING', 'CLEAN', 'QUARANTINED');
ALTER TABLE "Attachment"
  ADD COLUMN "scanState" "AttachmentScanState" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "scanDigest" TEXT,
  ADD CONSTRAINT "Attachment_scan_digest_check" CHECK (
    ("scanState" = 'CLEAN' AND "scanDigest" IS NOT NULL AND "scanDigest" ~ '^[0-9a-f]{64}$')
    OR ("scanState" <> 'CLEAN' AND "scanDigest" IS NULL)
  );

-- Historical extraction results are inaccessible until the original object is scanned.
-- Previously completed managed objects need a fresh durable processing event.
WITH historical AS (
  UPDATE "Attachment" AS a
  SET "processingStatus" = 'PENDING', "processedAt" = NULL, "processingError" = NULL
  WHERE a."storageProvider" = 'CLOUDFLARE_R2'
    AND a."processingStatus" = 'COMPLETED'
  RETURNING a."id", a."contentId"
)
INSERT INTO "DocumentProcessingOutboxEvent" ("id", "attachmentId", "userId", "updatedAt")
SELECT 'rescan-' || historical."id", historical."id", c."userId", NOW()
FROM historical JOIN "Content" c ON c."id" = historical."contentId";
COMMIT;
