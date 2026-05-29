ALTER TABLE "Invoice" ADD COLUMN "quickBooksBalance" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "quickBooksTotalAmount" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "quickBooksPaidAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID';

CREATE INDEX "Invoice_paymentStatus_idx" ON "Invoice"("paymentStatus");
