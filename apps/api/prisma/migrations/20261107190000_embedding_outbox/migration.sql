CREATE TYPE "EmbeddingOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'DEAD_LETTER');

CREATE TABLE "EmbeddingOutboxEvent" (
  "id" TEXT NOT NULL,
  "chunkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "status" "EmbeddingOutboxStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMP(3),
  "processedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmbeddingOutboxEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmbeddingOutboxEvent_chunkId_fkey"
    FOREIGN KEY ("chunkId") REFERENCES "DocumentChunk"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EmbeddingOutboxEvent_chunkId_provider_model_key"
  ON "EmbeddingOutboxEvent"("chunkId", "provider", "model");
CREATE INDEX "EmbeddingOutboxEvent_status_availableAt_createdAt_idx"
  ON "EmbeddingOutboxEvent"("status", "availableAt", "createdAt");
CREATE INDEX "EmbeddingOutboxEvent_status_lockedAt_idx"
  ON "EmbeddingOutboxEvent"("status", "lockedAt");
