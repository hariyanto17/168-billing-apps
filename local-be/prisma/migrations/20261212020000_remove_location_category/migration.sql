UPDATE "transaction_outbox"
SET "payload" = "payload" #- '{payload,transaction,location}'
WHERE "payload" #> '{payload,transaction}' IS NOT NULL;

UPDATE "legacy_relay_state_imports" AS imports
SET "payload" = (
  SELECT COALESCE(
    jsonb_object_agg(
      entry.key,
      CASE
        WHEN jsonb_typeof(entry.value) = 'object' THEN entry.value - 'location'
        ELSE entry.value
      END
    ),
    '{}'::jsonb
  )
  FROM jsonb_each(imports."payload") AS entry
)
WHERE jsonb_typeof(imports."payload") = 'object';

ALTER TABLE "billing_sessions"
  DROP CONSTRAINT IF EXISTS "billing_sessions_location_check",
  DROP COLUMN "location";

ALTER TABLE "relay_states"
  DROP CONSTRAINT IF EXISTS "relay_states_location_check",
  DROP COLUMN "location";

ALTER TABLE "transactions"
  DROP CONSTRAINT IF EXISTS "transactions_location_check",
  DROP COLUMN "location";
