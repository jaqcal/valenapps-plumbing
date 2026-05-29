-- CreateTable
CREATE TABLE "RefrigerantAsset" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "customerId" TEXT,
    "name" TEXT NOT NULL,
    "siteName" TEXT,
    "location" TEXT,
    "equipmentType" TEXT NOT NULL,
    "manufacturer" TEXT,
    "modelNumber" TEXT,
    "serialNumber" TEXT,
    "refrigerantType" TEXT NOT NULL,
    "fullChargeLbs" DECIMAL(10,3) NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'comfort_cooling',
    "containsOds" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefrigerantAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefrigerantEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "assetId" TEXT,
    "jobId" TEXT,
    "technicianUserId" TEXT,
    "eventType" TEXT NOT NULL,
    "eventDate" TIMESTAMP(3) NOT NULL,
    "refrigerantType" TEXT NOT NULL,
    "poundsAdded" DECIMAL(10,3),
    "poundsRecovered" DECIMAL(10,3),
    "poundsTransferred" DECIMAL(10,3),
    "cylinderTag" TEXT,
    "transferRecipient" TEXT,
    "leakInspectionMethod" TEXT,
    "leakLocations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verificationTestType" TEXT,
    "verificationTestResult" TEXT,
    "disposalLocation" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefrigerantEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RefrigerantAsset_companyId_idx" ON "RefrigerantAsset"("companyId");

-- CreateIndex
CREATE INDEX "RefrigerantAsset_customerId_idx" ON "RefrigerantAsset"("customerId");

-- CreateIndex
CREATE INDEX "RefrigerantAsset_refrigerantType_idx" ON "RefrigerantAsset"("refrigerantType");

-- CreateIndex
CREATE INDEX "RefrigerantAsset_active_idx" ON "RefrigerantAsset"("active");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_companyId_idx" ON "RefrigerantEvent"("companyId");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_assetId_idx" ON "RefrigerantEvent"("assetId");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_jobId_idx" ON "RefrigerantEvent"("jobId");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_eventDate_idx" ON "RefrigerantEvent"("eventDate");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_eventType_idx" ON "RefrigerantEvent"("eventType");

-- CreateIndex
CREATE INDEX "RefrigerantEvent_refrigerantType_idx" ON "RefrigerantEvent"("refrigerantType");

-- AddForeignKey
ALTER TABLE "RefrigerantAsset" ADD CONSTRAINT "RefrigerantAsset_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantAsset" ADD CONSTRAINT "RefrigerantAsset_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEvent" ADD CONSTRAINT "RefrigerantEvent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEvent" ADD CONSTRAINT "RefrigerantEvent_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "RefrigerantAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEvent" ADD CONSTRAINT "RefrigerantEvent_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEvent" ADD CONSTRAINT "RefrigerantEvent_technicianUserId_fkey" FOREIGN KEY ("technicianUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
