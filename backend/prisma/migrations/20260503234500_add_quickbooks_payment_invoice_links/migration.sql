-- CreateTable
CREATE TABLE "QuickBooksPaymentInvoiceLink" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "quickBooksPaymentId" TEXT NOT NULL,
    "quickBooksInvoiceId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "paymentSyncToken" TEXT,
    "amount" TEXT,
    "operation" TEXT,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickBooksPaymentInvoiceLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuickBooksPaymentInvoiceLink_companyId_quickBooksPaymentId_quickBooksInvoiceId_key" ON "QuickBooksPaymentInvoiceLink"("companyId", "quickBooksPaymentId", "quickBooksInvoiceId");

-- CreateIndex
CREATE INDEX "QuickBooksPaymentInvoiceLink_companyId_idx" ON "QuickBooksPaymentInvoiceLink"("companyId");

-- CreateIndex
CREATE INDEX "QuickBooksPaymentInvoiceLink_quickBooksPaymentId_idx" ON "QuickBooksPaymentInvoiceLink"("quickBooksPaymentId");

-- CreateIndex
CREATE INDEX "QuickBooksPaymentInvoiceLink_quickBooksInvoiceId_idx" ON "QuickBooksPaymentInvoiceLink"("quickBooksInvoiceId");

-- CreateIndex
CREATE INDEX "QuickBooksPaymentInvoiceLink_invoiceId_idx" ON "QuickBooksPaymentInvoiceLink"("invoiceId");

-- CreateIndex
CREATE INDEX "QuickBooksPaymentInvoiceLink_deletedAt_idx" ON "QuickBooksPaymentInvoiceLink"("deletedAt");

-- AddForeignKey
ALTER TABLE "QuickBooksPaymentInvoiceLink" ADD CONSTRAINT "QuickBooksPaymentInvoiceLink_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickBooksPaymentInvoiceLink" ADD CONSTRAINT "QuickBooksPaymentInvoiceLink_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
