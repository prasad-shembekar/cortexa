CREATE TABLE "OutboxDeadLetterResolution" (
  "queue" TEXT NOT NULL CHECK ("queue" IN ('search', 'documents', 'embeddings')),
  "eventId" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL,
  "eventCreatedAt" TIMESTAMP(3) NOT NULL,
  "resolvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("queue", "eventId")
);
CREATE INDEX "OutboxDeadLetterResolution_resolvedAt_idx"
  ON "OutboxDeadLetterResolution" ("resolvedAt");
