CREATE TABLE "BillingAccount" (
  "organizationId" TEXT PRIMARY KEY REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "customerId" TEXT UNIQUE,
  "subscriptionId" TEXT UNIQUE,
  "priceId" TEXT,
  "subscriptionStatus" TEXT,
  "currentPeriodEnd" TIMESTAMP(3),
  "trialEnd" TIMESTAMP(3),
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "checkoutAttempt" TEXT,
  "checkoutPriceId" TEXT,
  "checkoutSessionId" TEXT,
  "checkoutExpiresAt" TIMESTAMP(3),
  "reconcileLease" TEXT,
  "reconcileUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "BillingInvoice" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "BillingAccount"("organizationId") ON DELETE CASCADE ON UPDATE CASCADE,
  "number" TEXT,
  "currency" TEXT NOT NULL,
  "amountDue" INTEGER NOT NULL,
  "amountPaid" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "BillingInvoice_organizationId_issuedAt_idx" ON "BillingInvoice" ("organizationId", "issuedAt");

CREATE TABLE "BillingWebhookEvent" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3)
);
CREATE INDEX "BillingWebhookEvent_availableAt_idx" ON "BillingWebhookEvent" ("availableAt");
CREATE INDEX "BillingWebhookEvent_customerId_idx" ON "BillingWebhookEvent" ("customerId");
