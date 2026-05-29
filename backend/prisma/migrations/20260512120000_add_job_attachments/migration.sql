-- Add storage-backed photo attachments for job work orders.
CREATE TABLE "JobAttachment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "storageKey" TEXT,
    "url" TEXT,
    "uploadedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JobAttachment_companyId_idx" ON "JobAttachment"("companyId");
CREATE INDEX "JobAttachment_jobId_idx" ON "JobAttachment"("jobId");
CREATE INDEX "JobAttachment_uploadedByUserId_idx" ON "JobAttachment"("uploadedByUserId");

ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobAttachment" ADD CONSTRAINT "JobAttachment_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
