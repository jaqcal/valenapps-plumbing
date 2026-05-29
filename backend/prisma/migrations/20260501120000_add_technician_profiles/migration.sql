CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS "Technician" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "companyId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'Technician',
    "email" TEXT,
    "phone" TEXT,
    "availability" TEXT NOT NULL DEFAULT 'Mon-Fri',
    "serviceArea" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "defaultWindow" TEXT,
    "routeStartAddress" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Technician_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Technician_userId_key" ON "Technician"("userId");
CREATE INDEX IF NOT EXISTS "Technician_companyId_idx" ON "Technician"("companyId");
CREATE INDEX IF NOT EXISTS "Technician_name_idx" ON "Technician"("name");
CREATE INDEX IF NOT EXISTS "Technician_email_idx" ON "Technician"("email");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Technician_companyId_fkey'
    ) THEN
        ALTER TABLE "Technician" ADD CONSTRAINT "Technician_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Technician_userId_fkey'
    ) THEN
        ALTER TABLE "Technician" ADD CONSTRAINT "Technician_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

INSERT INTO "Technician" (
    "id",
    "companyId",
    "userId",
    "name",
    "email",
    "notes",
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    "companyId",
    "id",
    COALESCE(NULLIF(TRIM(CONCAT(COALESCE("firstName", ''), ' ', COALESCE("lastName", ''))), ''), "email"),
    "email",
    'Created from technician user.',
    CURRENT_TIMESTAMP
FROM "User"
WHERE "role" = 'TECHNICIAN'
  AND "status" = 'ACTIVE'
ON CONFLICT ("userId") DO NOTHING;

INSERT INTO "Technician" (
    "id",
    "companyId",
    "name",
    "availability",
    "notes",
    "updatedAt"
)
SELECT DISTINCT
    gen_random_uuid()::text,
    j."companyId",
    j."tech",
    'Assigned',
    'Recovered from assigned jobs.',
    CURRENT_TIMESTAMP
FROM "Job" j
WHERE j."tech" IS NOT NULL
  AND TRIM(j."tech") <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM "Technician" t
    WHERE t."companyId" = j."companyId"
      AND LOWER(TRIM(t."name")) = LOWER(TRIM(j."tech"))
  );
