BEGIN;

ALTER TABLE "local_product_sales"
ADD COLUMN "billing_session_id" UUID;

ALTER TABLE "local_product_sales"
ADD CONSTRAINT "local_product_sales_billing_session_id_fkey"
FOREIGN KEY ("billing_session_id")
REFERENCES "billing_sessions"("id")
ON DELETE NO ACTION
ON UPDATE NO ACTION;

CREATE INDEX "local_product_sales_billing_session_idx"
ON "local_product_sales"("billing_session_id");

COMMIT;
