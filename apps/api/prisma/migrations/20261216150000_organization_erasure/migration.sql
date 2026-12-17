ALTER TABLE "Organization" ADD COLUMN "deletionRequestedAt" TIMESTAMP(3);

CREATE TABLE "OrganizationErasure" (
    "organizationId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrganizationErasure_pkey" PRIMARY KEY ("organizationId")
);

CREATE INDEX "OrganizationErasure_availableAt_organizationId_idx"
ON "OrganizationErasure"("availableAt", "organizationId");
