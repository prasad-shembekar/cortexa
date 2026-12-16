CREATE TABLE "BrowserPushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    CONSTRAINT "BrowserPushSubscription_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BrowserPushSubscription_sessionId_userId_fkey"
      FOREIGN KEY ("sessionId", "userId") REFERENCES "AuthSession"("id", "userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BrowserPushSubscription_sessionId_endpoint_key"
ON "BrowserPushSubscription"("sessionId", "endpoint");
CREATE INDEX "BrowserPushSubscription_userId_idx" ON "BrowserPushSubscription"("userId");

CREATE TABLE "BrowserPushDelivery" (
    "notificationId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "BrowserPushDelivery_pkey" PRIMARY KEY ("notificationId", "subscriptionId"),
    CONSTRAINT "BrowserPushDelivery_notificationId_fkey"
      FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BrowserPushDelivery_subscriptionId_fkey"
      FOREIGN KEY ("subscriptionId") REFERENCES "BrowserPushSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BrowserPushDelivery_availableAt_notificationId_subscriptionId_idx"
ON "BrowserPushDelivery"("availableAt", "notificationId", "subscriptionId");
CREATE INDEX "BrowserPushDelivery_subscriptionId_idx" ON "BrowserPushDelivery"("subscriptionId");
