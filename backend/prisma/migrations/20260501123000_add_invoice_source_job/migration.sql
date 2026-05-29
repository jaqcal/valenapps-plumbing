ALTER TABLE "Invoice" ADD COLUMN "sourceJobId" TEXT;

CREATE INDEX "Invoice_sourceJobId_idx" ON "Invoice"("sourceJobId");
