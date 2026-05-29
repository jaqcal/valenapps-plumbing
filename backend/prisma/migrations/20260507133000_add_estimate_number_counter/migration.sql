CREATE TABLE "EstimateNumberCounter" (
    "companyId" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 2216,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstimateNumberCounter_pkey" PRIMARY KEY ("companyId")
);

INSERT INTO "EstimateNumberCounter" ("companyId", "lastNumber", "updatedAt")
SELECT
    c."id",
    COALESCE(
        MAX(
            CASE
                WHEN e."publicId" ~ '^EST-[0-9]+$'
                THEN substring(e."publicId" from 5)::integer
                ELSE NULL
            END
        ),
        2216
    ) AS "lastNumber",
    NOW()
FROM "Company" c
LEFT JOIN "Estimate" e ON e."companyId" = c."id"
GROUP BY c."id";

ALTER TABLE "EstimateNumberCounter" ADD CONSTRAINT "EstimateNumberCounter_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
