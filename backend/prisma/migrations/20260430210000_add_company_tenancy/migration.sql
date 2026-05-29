-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- Backfill current single-tenant data into one default company.
INSERT INTO "Company" ("id", "name")
VALUES ('default-company', 'Valen Apps Service');

-- Add tenant columns.
ALTER TABLE "Customer" ADD COLUMN "companyId" TEXT;
ALTER TABLE "Job" ADD COLUMN "companyId" TEXT;
ALTER TABLE "Estimate" ADD COLUMN "companyId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "companyId" TEXT;
ALTER TABLE "User" ADD COLUMN "companyId" TEXT;
ALTER TABLE "AppSettings" ADD COLUMN "companyId" TEXT;
ALTER TABLE "EmailSettings" ADD COLUMN "companyId" TEXT;

-- Backfill existing records.
UPDATE "Customer" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "Job" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "Estimate" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "Invoice" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "User" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "AppSettings" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;
UPDATE "EmailSettings" SET "companyId" = 'default-company' WHERE "companyId" IS NULL;

-- Require tenant columns after backfill.
ALTER TABLE "Customer" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Job" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Estimate" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "User" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "AppSettings" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "EmailSettings" ALTER COLUMN "companyId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Customer_companyId_idx" ON "Customer"("companyId");
CREATE INDEX "Job_companyId_idx" ON "Job"("companyId");
CREATE INDEX "Estimate_companyId_idx" ON "Estimate"("companyId");
CREATE INDEX "Invoice_companyId_idx" ON "Invoice"("companyId");
CREATE INDEX "User_companyId_idx" ON "User"("companyId");
CREATE INDEX "AppSettings_companyId_idx" ON "AppSettings"("companyId");
CREATE INDEX "EmailSettings_companyId_idx" ON "EmailSettings"("companyId");
DROP INDEX "Job_publicId_key";
DROP INDEX "Estimate_publicId_key";
DROP INDEX "Invoice_publicId_key";
CREATE UNIQUE INDEX "Job_companyId_publicId_key" ON "Job"("companyId", "publicId");
CREATE UNIQUE INDEX "Estimate_companyId_publicId_key" ON "Estimate"("companyId", "publicId");
CREATE UNIQUE INDEX "Invoice_companyId_publicId_key" ON "Invoice"("companyId", "publicId");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Job" ADD CONSTRAINT "Job_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Estimate" ADD CONSTRAINT "Estimate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmailSettings" ADD CONSTRAINT "EmailSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
