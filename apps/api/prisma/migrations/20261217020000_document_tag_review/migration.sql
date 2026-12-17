ALTER TABLE "Attachment"
  ADD COLUMN "classificationOverride" "DocumentClassification",
  ADD COLUMN "tagSuggestionDigest" TEXT,
  ADD CONSTRAINT "Attachment_classification_override_scan_check"
    CHECK ("classificationOverride" IS NULL OR "scanState" = 'CLEAN');

CREATE TABLE "AttachmentTagSuggestion" (
  "id" TEXT PRIMARY KEY,
  "attachmentId" TEXT NOT NULL REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sourceDigest" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "AttachmentTagSuggestion_attachmentId_name_key" UNIQUE ("attachmentId", "name")
);
CREATE INDEX "Attachment_tag_suggestions_backfill_idx" ON "Attachment" ("id")
WHERE "tagSuggestionDigest" IS NULL AND "scanState" = 'CLEAN' AND "processingStatus" = 'COMPLETED';
