-- CreateTable
CREATE TABLE "RefrigerantEventAttachment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "storageKey" TEXT,
    "url" TEXT,
    "uploadedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefrigerantEventAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RefrigerantEventAttachment_companyId_idx" ON "RefrigerantEventAttachment"("companyId");

-- CreateIndex
CREATE INDEX "RefrigerantEventAttachment_eventId_idx" ON "RefrigerantEventAttachment"("eventId");

-- CreateIndex
CREATE INDEX "RefrigerantEventAttachment_uploadedByUserId_idx" ON "RefrigerantEventAttachment"("uploadedByUserId");

-- CreateIndex
CREATE INDEX "RefrigerantEventAttachment_documentType_idx" ON "RefrigerantEventAttachment"("documentType");

-- AddForeignKey
ALTER TABLE "RefrigerantEventAttachment" ADD CONSTRAINT "RefrigerantEventAttachment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEventAttachment" ADD CONSTRAINT "RefrigerantEventAttachment_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "RefrigerantEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefrigerantEventAttachment" ADD CONSTRAINT "RefrigerantEventAttachment_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
