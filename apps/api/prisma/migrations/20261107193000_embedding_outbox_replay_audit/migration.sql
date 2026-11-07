
CREATE TABLE "EmbeddingOutboxReplayAudit" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "previousAttempts" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmbeddingOutboxReplayAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmbeddingOutboxReplayAudit_eventId_createdAt_idx"
  ON "EmbeddingOutboxReplayAudit"("eventId", "createdAt");
CREATE INDEX "EmbeddingOutboxReplayAudit_createdAt_idx"
  ON "EmbeddingOutboxReplayAudit"("createdAt");
