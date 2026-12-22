BEGIN;

ALTER TABLE "billing_sessions"
  DROP CONSTRAINT IF EXISTS "billing_sessions_payment_type_check";
ALTER TABLE "transactions"
  DROP CONSTRAINT IF EXISTS "transactions_payment_type_check";
ALTER TABLE "payments"
  DROP CONSTRAINT IF EXISTS "payments_payment_type_check";
ALTER TABLE "local_product_payments"
  DROP CONSTRAINT IF EXISTS "local_product_payments_type_check";

UPDATE "billing_sessions" SET "payment_type" = 'transfer' WHERE "payment_type" = 'qris';
UPDATE "transactions" SET "payment_type" = 'transfer' WHERE "payment_type" = 'qris';
UPDATE "payments" SET "payment_type" = 'transfer' WHERE "payment_type" = 'qris';
UPDATE "local_product_payments" SET "payment_type" = 'transfer' WHERE "payment_type" = 'qris';

UPDATE "transaction_outbox"
SET "payload" = jsonb_set(
  "payload",
  '{payload,transaction,paymentType}',
  '"transfer"'::jsonb
)
WHERE "payload" #>> '{payload,transaction,paymentType}' = 'qris';

UPDATE "transaction_outbox" AS outbox
SET "payload" = jsonb_set(
  outbox."payload",
  '{payload,transaction,payments}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN payment.value ->> 'paymentType' = 'qris'
          THEN jsonb_set(payment.value, '{paymentType}', '"transfer"'::jsonb)
        ELSE payment.value
      END
      ORDER BY payment.ordinality
    )
    FROM jsonb_array_elements(outbox."payload" #> '{payload,transaction,payments}')
      WITH ORDINALITY AS payment(value, ordinality)
  )
)
WHERE jsonb_typeof(outbox."payload" #> '{payload,transaction,payments}') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(outbox."payload" #> '{payload,transaction,payments}')
      AS payment(value)
    WHERE payment.value ->> 'paymentType' = 'qris'
  );

UPDATE "transaction_outbox" AS outbox
SET "payload" = jsonb_set(
  outbox."payload",
  '{payload,productSale,payments}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN payment.value ->> 'paymentType' = 'qris'
          THEN jsonb_set(payment.value, '{paymentType}', '"transfer"'::jsonb)
        ELSE payment.value
      END
      ORDER BY payment.ordinality
    )
    FROM jsonb_array_elements(outbox."payload" #> '{payload,productSale,payments}')
      WITH ORDINALITY AS payment(value, ordinality)
  )
)
WHERE jsonb_typeof(outbox."payload" #> '{payload,productSale,payments}') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(outbox."payload" #> '{payload,productSale,payments}')
      AS payment(value)
    WHERE payment.value ->> 'paymentType' = 'qris'
  );

ALTER TABLE "billing_sessions"
  ADD CONSTRAINT "billing_sessions_payment_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer', 'bb'));
ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_payment_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer', 'bb'));
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_payment_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer'));
ALTER TABLE "local_product_payments"
  ADD CONSTRAINT "local_product_payments_type_check"
  CHECK ("payment_type" IN ('tunai', 'transfer'));

COMMIT;
