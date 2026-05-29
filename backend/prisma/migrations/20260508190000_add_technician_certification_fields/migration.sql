-- Add Section 608 certification metadata for refrigerant tracking records.
ALTER TABLE "Technician"
ADD COLUMN "certificationType" TEXT,
ADD COLUMN "certificationNumber" TEXT,
ADD COLUMN "certificationExpiresAt" TIMESTAMP(3),
ADD COLUMN "certificationDocumentName" TEXT;
