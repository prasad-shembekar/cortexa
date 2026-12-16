CREATE TABLE "ManagedObjectDeletion" (
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ManagedObjectDeletion_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "ManagedObjectDeletion_availableAt_key_idx"
ON "ManagedObjectDeletion"("availableAt", "key");
