CREATE TABLE "AccountErasure" (
    "userId" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountErasure_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "AccountErasure_availableAt_userId_idx"
ON "AccountErasure"("availableAt", "userId");
