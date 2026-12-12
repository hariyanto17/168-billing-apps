ALTER TABLE "cloud_sync_events"
  DROP CONSTRAINT IF EXISTS "cloud_sync_events_event_type_check",
  ADD CONSTRAINT "cloud_sync_events_event_type_check"
    CHECK ("event_type" IN ('transaction.completed', 'product_sale.completed'));
