CREATE TABLE "RefrigerantAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "performedByUserId" TEXT,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefrigerantAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RefrigerantAuditLog_companyId_idx" ON "RefrigerantAuditLog"("companyId");
CREATE INDEX "RefrigerantAuditLog_performedByUserId_idx" ON "RefrigerantAuditLog"("performedByUserId");
CREATE INDEX "RefrigerantAuditLog_resourceType_idx" ON "RefrigerantAuditLog"("resourceType");
CREATE INDEX "RefrigerantAuditLog_resourceId_idx" ON "RefrigerantAuditLog"("resourceId");
CREATE INDEX "RefrigerantAuditLog_action_idx" ON "RefrigerantAuditLog"("action");
CREATE INDEX "RefrigerantAuditLog_createdAt_idx" ON "RefrigerantAuditLog"("createdAt");

ALTER TABLE "RefrigerantAuditLog" ADD CONSTRAINT "RefrigerantAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefrigerantAuditLog" ADD CONSTRAINT "RefrigerantAuditLog_performedByUserId_fkey" FOREIGN KEY ("performedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
