CREATE TYPE "SearchOutboxEntityType" AS ENUM ('CONTENT', 'FOLDER', 'ATTACHMENT');
CREATE TYPE "SearchOutboxOperation" AS ENUM ('UPSERT', 'DELETE');
CREATE TYPE "SearchOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'DEAD_LETTER');

CREATE TABLE "SearchOutboxEvent" (
    "id" TEXT NOT NULL,
    "entityType" "SearchOutboxEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "operation" "SearchOutboxOperation" NOT NULL,
    "status" "SearchOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchOutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SearchOutboxEvent_status_availableAt_createdAt_idx"
ON "SearchOutboxEvent"("status", "availableAt", "createdAt");

CREATE INDEX "SearchOutboxEvent_status_lockedAt_idx"
ON "SearchOutboxEvent"("status", "lockedAt");

CREATE INDEX "SearchOutboxEvent_entityType_entityId_createdAt_idx"
ON "SearchOutboxEvent"("entityType", "entityId", "createdAt");
