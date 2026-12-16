CREATE TABLE "PersonalArchive" (
    "userId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lease" TEXT,
    "failedAt" TIMESTAMP(3),
    "objectKey" TEXT,
    "expiresAt" TIMESTAMP(3),
    "ticketHash" TEXT,
    "ticketSessionId" TEXT,
    "ticketExpiresAt" TIMESTAMP(3),
    CONSTRAINT "PersonalArchive_pkey" PRIMARY KEY ("userId")
);

CREATE UNIQUE INDEX "PersonalArchive_ticketHash_key" ON "PersonalArchive"("ticketHash");
CREATE INDEX "PersonalArchive_availableAt_userId_idx" ON "PersonalArchive"("availableAt", "userId");
