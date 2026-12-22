ALTER TABLE "local_installation"
  DROP CONSTRAINT IF EXISTS "local_installation_check2";

ALTER TABLE "local_installation"
  ADD CONSTRAINT "local_installation_check2"
  CHECK (
    ("enrollment_status" = 'unregistered' AND "device_id" IS NULL)
    OR ("enrollment_status" = 'pending' AND "device_id" IS NULL)
    OR ("enrollment_status" IN ('active', 'revoked') AND "device_id" IS NOT NULL)
  );
