CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "ChunkEmbedding" (
  "id" TEXT NOT NULL,
  "chunkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "dimensions" INTEGER NOT NULL DEFAULT 1536,
  "embedding" vector(1536) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChunkEmbedding_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChunkEmbedding_chunkId_fkey"
    FOREIGN KEY ("chunkId") REFERENCES "DocumentChunk"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ChunkEmbedding_dimensions_check"
    CHECK ("dimensions" = 1536)
);

CREATE UNIQUE INDEX "ChunkEmbedding_chunkId_provider_model_key"
  ON "ChunkEmbedding"("chunkId", "provider", "model");

CREATE INDEX "ChunkEmbedding_userId_model_idx"
  ON "ChunkEmbedding"("userId", "model");

CREATE INDEX "ChunkEmbedding_embedding_hnsw_idx"
  ON "ChunkEmbedding" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
