ALTER TABLE "Customer" ADD COLUMN "quickBooksCustomerId" TEXT,
ADD COLUMN "quickBooksSyncToken" TEXT,
ADD COLUMN "quickBooksSyncStatus" TEXT,
ADD COLUMN "quickBooksLastSyncedAt" TIMESTAMP(3);

ALTER TABLE "Invoice" ADD COLUMN "billingSource" TEXT NOT NULL DEFAULT 'built_in',
ADD COLUMN "quickBooksInvoiceId" TEXT,
ADD COLUMN "quickBooksSyncToken" TEXT,
ADD COLUMN "quickBooksSyncStatus" TEXT,
ADD COLUMN "quickBooksLastSyncedAt" TIMESTAMP(3);

CREATE INDEX "Customer_quickBooksCustomerId_idx" ON "Customer"("quickBooksCustomerId");
CREATE INDEX "Invoice_quickBooksInvoiceId_idx" ON "Invoice"("quickBooksInvoiceId");
CREATE INDEX "Invoice_quickBooksSyncStatus_idx" ON "Invoice"("quickBooksSyncStatus");
