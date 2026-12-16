CREATE TABLE "AttachmentVisualPreview" (
  "attachmentId" TEXT NOT NULL PRIMARY KEY,
  "sourceDigest" TEXT NOT NULL,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TIMESTAMP(3),
  "thumbnail" BYTEA,
  "preview" BYTEA,
  CONSTRAINT "AttachmentVisualPreview_attachmentId_fkey"
    FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Attachment_visual_preview_candidates_idx" ON "Attachment" ("id")
WHERE "scanState" = 'CLEAN' AND "scanDigest" IS NOT NULL
  AND "mimeType" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif');
