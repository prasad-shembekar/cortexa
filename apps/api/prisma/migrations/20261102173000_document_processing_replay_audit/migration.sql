ALTER TYPE "DocumentProcessingOutboxStatus" ADD VALUE 'REPLAYED';

CREATE TABLE "DocumentProcessingOutboxReplayAudit" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "previousAttempts" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentProcessingOutboxReplayAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentProcessingOutboxReplayAudit_eventId_createdAt_idx"
  ON "DocumentProcessingOutboxReplayAudit"("eventId", "createdAt");
CREATE INDEX "DocumentProcessingOutboxReplayAudit_createdAt_idx"
  ON "DocumentProcessingOutboxReplayAudit"("createdAt");
