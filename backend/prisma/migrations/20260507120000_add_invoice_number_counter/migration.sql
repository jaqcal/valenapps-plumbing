CREATE TABLE "InvoiceNumberCounter" (
    "companyId" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 3190,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceNumberCounter_pkey" PRIMARY KEY ("companyId")
);

INSERT INTO "InvoiceNumberCounter" ("companyId", "lastNumber", "updatedAt")
SELECT
    c."id",
    COALESCE(
        MAX(
            CASE
                WHEN i."publicId" ~ '^INV-[0-9]+$'
                THEN substring(i."publicId" from 5)::integer
                ELSE NULL
            END
        ),
        3190
    ) AS "lastNumber",
    NOW()
FROM "Company" c
LEFT JOIN "Invoice" i ON i."companyId" = c."id"
GROUP BY c."id";

ALTER TABLE "InvoiceNumberCounter" ADD CONSTRAINT "InvoiceNumberCounter_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
