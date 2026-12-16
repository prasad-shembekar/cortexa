CREATE TYPE "DocumentClassification" AS ENUM (
  'INVOICE', 'AGREEMENT', 'RESEARCH', 'MEETING_NOTES', 'DATASET', 'IMAGE', 'MEDIA', 'GENERAL'
);
ALTER TABLE "Attachment"
  ADD COLUMN "classification" "DocumentClassification",
  ADD CONSTRAINT "Attachment_classification_scan_check"
    CHECK ("classification" IS NULL OR "scanState" = 'CLEAN');
CREATE INDEX "Attachment_classification_backfill_idx" ON "Attachment" ("id")
WHERE "classification" IS NULL AND "scanState" = 'CLEAN' AND "processingStatus" = 'COMPLETED';
