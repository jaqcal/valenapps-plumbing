ALTER TABLE "Job" ADD COLUMN "assignedUserId" TEXT;

UPDATE "Job" AS job
SET "assignedUserId" = "user"."id"
FROM "User" AS "user"
WHERE job."assignedUserId" IS NULL
  AND job."companyId" = "user"."companyId"
  AND "user"."role" = 'TECHNICIAN'
  AND "user"."status" = 'ACTIVE'
  AND lower(trim(coalesce(job."tech", ''))) = lower(trim(concat_ws(' ', "user"."firstName", "user"."lastName")));

CREATE INDEX "Job_assignedUserId_idx" ON "Job"("assignedUserId");

ALTER TABLE "Job" ADD CONSTRAINT "Job_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
