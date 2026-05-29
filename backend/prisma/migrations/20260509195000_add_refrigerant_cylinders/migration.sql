CREATE TABLE "RefrigerantCylinder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "refrigerantType" TEXT NOT NULL,
    "capacityLbs" DECIMAL(10,3),
    "currentLbs" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'available',
    "location" TEXT,
    "assignedTechnicianUserId" TEXT,
    "lastServiceDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefrigerantCylinder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RefrigerantCylinder_companyId_tag_key" ON "RefrigerantCylinder"("companyId", "tag");
CREATE INDEX "RefrigerantCylinder_companyId_idx" ON "RefrigerantCylinder"("companyId");
CREATE INDEX "RefrigerantCylinder_refrigerantType_idx" ON "RefrigerantCylinder"("refrigerantType");
CREATE INDEX "RefrigerantCylinder_status_idx" ON "RefrigerantCylinder"("status");
CREATE INDEX "RefrigerantCylinder_assignedTechnicianUserId_idx" ON "RefrigerantCylinder"("assignedTechnicianUserId");

ALTER TABLE "RefrigerantCylinder" ADD CONSTRAINT "RefrigerantCylinder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefrigerantCylinder" ADD CONSTRAINT "RefrigerantCylinder_assignedTechnicianUserId_fkey" FOREIGN KEY ("assignedTechnicianUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
