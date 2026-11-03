CREATE TYPE "DocumentProcessingOutboxStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'DISPATCHED',
  'DEAD_LETTER'
);

CREATE TABLE "DocumentProcessingOutboxEvent" (
  "id" TEXT NOT NULL,
  "attachmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "DocumentProcessingOutboxStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "dispatchedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentProcessingOutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentProcessingOutboxEvent_status_availableAt_createdAt_idx"
  ON "DocumentProcessingOutboxEvent"("status", "availableAt", "createdAt");
CREATE INDEX "DocumentProcessingOutboxEvent_status_lockedAt_idx"
  ON "DocumentProcessingOutboxEvent"("status", "lockedAt");
CREATE INDEX "DocumentProcessingOutboxEvent_attachmentId_createdAt_idx"
  ON "DocumentProcessingOutboxEvent"("attachmentId", "createdAt");

ALTER TABLE "DocumentProcessingOutboxEvent"
  ADD CONSTRAINT "DocumentProcessingOutboxEvent_attachmentId_fkey"
  FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentChunk"
  ADD COLUMN "startOffset" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "endOffset" INTEGER NOT NULL DEFAULT 0;
