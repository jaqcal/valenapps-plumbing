CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELED', 'EXPIRED');

CREATE TABLE "CompanyEntitlement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "featureKey" TEXT NOT NULL,
    "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "grantedById" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyEntitlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompanyEntitlement_companyId_featureKey_key" ON "CompanyEntitlement"("companyId", "featureKey");
CREATE INDEX "CompanyEntitlement_companyId_idx" ON "CompanyEntitlement"("companyId");
CREATE INDEX "CompanyEntitlement_featureKey_idx" ON "CompanyEntitlement"("featureKey");
CREATE INDEX "CompanyEntitlement_status_idx" ON "CompanyEntitlement"("status");
CREATE INDEX "CompanyEntitlement_expiresAt_idx" ON "CompanyEntitlement"("expiresAt");
CREATE INDEX "CompanyEntitlement_grantedById_idx" ON "CompanyEntitlement"("grantedById");

ALTER TABLE "CompanyEntitlement" ADD CONSTRAINT "CompanyEntitlement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanyEntitlement" ADD CONSTRAINT "CompanyEntitlement_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
