BEGIN;

ALTER TABLE "cloud_transactions"
ADD COLUMN "billing_session_id" UUID;

ALTER TABLE "cloud_product_sales"
ADD COLUMN "billing_session_id" UUID;

CREATE INDEX "cloud_transactions_billing_session_idx"
ON "cloud_transactions"("installation_id", "billing_session_id");

CREATE INDEX "cloud_product_sales_billing_session_idx"
ON "cloud_product_sales"("installation_id", "billing_session_id");

COMMIT;
