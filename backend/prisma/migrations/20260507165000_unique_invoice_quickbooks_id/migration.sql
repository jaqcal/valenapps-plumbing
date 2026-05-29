CREATE UNIQUE INDEX "Invoice_companyId_quickBooksInvoiceId_key"
ON "Invoice"("companyId", "quickBooksInvoiceId");
