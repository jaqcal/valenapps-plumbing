ALTER TABLE "Job" ADD COLUMN "scheduledStart" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "scheduledEnd" TIMESTAMP(3);

CREATE INDEX "Job_scheduledStart_idx" ON "Job"("scheduledStart");
