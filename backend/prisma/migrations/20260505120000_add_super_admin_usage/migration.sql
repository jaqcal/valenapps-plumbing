-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "lastSignedInAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ApiUsageDaily" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "featureKey" TEXT,
    "count" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiUsageDaily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiUsageDaily_companyId_day_method_route_key" ON "ApiUsageDaily"("companyId", "day", "method", "route");

-- CreateIndex
CREATE INDEX "ApiUsageDaily_companyId_idx" ON "ApiUsageDaily"("companyId");

-- CreateIndex
CREATE INDEX "ApiUsageDaily_day_idx" ON "ApiUsageDaily"("day");

-- CreateIndex
CREATE INDEX "ApiUsageDaily_featureKey_idx" ON "ApiUsageDaily"("featureKey");

-- AddForeignKey
ALTER TABLE "ApiUsageDaily" ADD CONSTRAINT "ApiUsageDaily_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
