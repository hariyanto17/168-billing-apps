BEGIN;

ALTER TABLE "cloud_transactions"
  DROP CONSTRAINT IF EXISTS "cloud_transactions_payment_type_check";
ALTER TABLE "cloud_product_payments"
  DROP CONSTRAINT IF EXISTS "cloud_product_payments_type_check";

UPDATE "cloud_transactions"
SET "payment_type" = 'transfer'
WHERE "payment_type" = 'qris';
UPDATE "cloud_product_payments"
SET "payment_type" = 'transfer'
WHERE "payment_type" = 'qris';

-- Keep received sync-event payloads and their hashes as the original audit record.
UPDATE "cloud_transactions" AS ct
SET "payments" = (
  SELECT jsonb_agg(
    CASE
      WHEN payment.value ->> 'paymentType' = 'qris'
        THEN jsonb_set(payment.value, '{paymentType}', '"transfer"'::jsonb)
      ELSE payment.value
    END
    ORDER BY payment.ordinality
  )
  FROM jsonb_array_elements(ct."payments")
    WITH ORDINALITY AS payment(value, ordinality)
)
WHERE jsonb_typeof(ct."payments") = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(ct."payments") AS payment(value)
    WHERE payment.value ->> 'paymentType' = 'qris'
  );

ALTER TABLE "cloud_transactions"
  ADD CONSTRAINT "cloud_transactions_payment_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer', 'bb'));
ALTER TABLE "cloud_product_payments"
  ADD CONSTRAINT "cloud_product_payments_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer'));

COMMIT;
