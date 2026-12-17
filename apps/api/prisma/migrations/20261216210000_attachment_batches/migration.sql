CREATE TABLE "AttachmentBatch" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "contentId" TEXT NOT NULL REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AttachmentBatch_contentId_userId_createdAt_idx" ON "AttachmentBatch" ("contentId", "userId", "createdAt");
CREATE INDEX "AttachmentBatch_userId_idx" ON "AttachmentBatch" ("userId");

CREATE TABLE "AttachmentBatchItem" (
  "batchId" TEXT NOT NULL REFERENCES "AttachmentBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 19),
  "name" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" BETWEEN 1 AND 104857600),
  "lease" TEXT,
  "expiresAt" TIMESTAMP(3),
  "uploadedAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "attachmentId" TEXT REFERENCES "Attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  PRIMARY KEY ("batchId", "position")
);
CREATE UNIQUE INDEX "AttachmentBatchItem_attachmentId_key" ON "AttachmentBatchItem" ("attachmentId");
