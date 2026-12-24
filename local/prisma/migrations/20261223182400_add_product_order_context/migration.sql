BEGIN;

ALTER TABLE "local_product_sales"
ADD COLUMN "order_type" TEXT NOT NULL DEFAULT 'cafe',
ADD COLUMN "payment_option" TEXT NOT NULL DEFAULT 'now',
ADD COLUMN "customer_name" TEXT;

UPDATE "local_product_sales" AS sale
SET
  "order_type" = 'table',
  "payment_option" = session."payment_option",
  "customer_name" = session."customer_name"
FROM "billing_sessions" AS session
WHERE sale."billing_session_id" = session."id";

COMMIT;
