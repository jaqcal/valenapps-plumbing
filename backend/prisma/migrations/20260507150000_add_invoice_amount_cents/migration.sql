ALTER TABLE "Invoice" ADD COLUMN "amountCents" INTEGER NOT NULL DEFAULT 0;

UPDATE "Invoice"
SET "amountCents" = LEAST(
  2147483647::numeric,
  GREATEST(
    0::numeric,
    ROUND(
      (
        CASE
          WHEN parsed."cleanValue" ~ '^-?[0-9]+(\.[0-9]+)?$'
          THEN parsed."cleanValue"::numeric
          ELSE 0
        END
      ) * 100
    )
  )
)::integer
FROM (
  SELECT
    "id",
    regexp_replace(COALESCE("value", ''), '[^0-9.-]', '', 'g') AS "cleanValue"
  FROM "Invoice"
) parsed
WHERE "Invoice"."id" = parsed."id";
