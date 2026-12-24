BEGIN;

ALTER TABLE "cloud_product_sales"
ADD COLUMN "order_type" TEXT NOT NULL DEFAULT 'cafe',
ADD COLUMN "customer_name" TEXT;

UPDATE "cloud_product_sales" AS sale
SET
  "order_type" = 'table',
  "customer_name" = transaction."customer_name"
FROM "cloud_transactions" AS transaction
WHERE sale."installation_id" = transaction."installation_id"
  AND sale."billing_session_id" = transaction."billing_session_id";

COMMIT;
