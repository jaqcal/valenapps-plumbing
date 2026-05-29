CREATE TABLE "QuickBooksWebhookEvent" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT,
  "realmIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "result" JSONB,
  "lastError" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processingAt" TIMESTAMP(3),
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "QuickBooksWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "QuickBooksWebhookEvent_status_idx" ON "QuickBooksWebhookEvent"("status");
CREATE INDEX "QuickBooksWebhookEvent_transactionId_idx" ON "QuickBooksWebhookEvent"("transactionId");
CREATE INDEX "QuickBooksWebhookEvent_receivedAt_idx" ON "QuickBooksWebhookEvent"("receivedAt");
CREATE INDEX "QuickBooksWebhookEvent_processedAt_idx" ON "QuickBooksWebhookEvent"("processedAt");
