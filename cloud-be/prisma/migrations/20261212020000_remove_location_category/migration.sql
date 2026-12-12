ALTER TABLE "cloud_transactions"
  DROP CONSTRAINT IF EXISTS "cloud_transactions_location_check",
  DROP COLUMN "location";
