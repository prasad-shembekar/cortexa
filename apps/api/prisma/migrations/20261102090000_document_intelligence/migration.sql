CREATE TYPE "DocumentProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

ALTER TABLE "Attachment"
  ADD COLUMN "processingStatus" "DocumentProcessingStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "processingError" TEXT,
  ADD COLUMN "processedAt" TIMESTAMP(3);

UPDATE "Attachment"
SET "processingStatus" = 'FAILED',
    "processingError" = 'Attachment predates document processing; re-upload to extract text.';

CREATE TABLE "DocumentChunk" (
  "id" TEXT NOT NULL,
  "attachmentId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "chunkIndex" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  "characterCount" INTEGER NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentChunk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DocumentChunk_attachmentId_chunkIndex_key" ON "DocumentChunk"("attachmentId", "chunkIndex");
CREATE INDEX "DocumentChunk_contentId_chunkIndex_idx" ON "DocumentChunk"("contentId", "chunkIndex");
CREATE INDEX "Attachment_processingStatus_idx" ON "Attachment"("processingStatus");

ALTER TABLE "DocumentChunk" ADD CONSTRAINT "DocumentChunk_attachmentId_fkey"
  FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentChunk" ADD CONSTRAINT "DocumentChunk_contentId_fkey"
  FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;