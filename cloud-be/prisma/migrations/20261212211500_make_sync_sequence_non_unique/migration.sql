ALTER TABLE "cloud_sync_events"
  DROP CONSTRAINT IF EXISTS "cloud_sync_events_installation_sequence_key";

DROP INDEX IF EXISTS "cloud_sync_events_installation_sequence_key";
