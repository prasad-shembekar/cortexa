CREATE TABLE "SearchOutboxReplayAudit" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "previousAttempts" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchOutboxReplayAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SearchOutboxReplayAudit_eventId_createdAt_idx"
    ON "SearchOutboxReplayAudit"("eventId", "createdAt");

CREATE INDEX "SearchOutboxReplayAudit_createdAt_idx"
    ON "SearchOutboxReplayAudit"("createdAt");
