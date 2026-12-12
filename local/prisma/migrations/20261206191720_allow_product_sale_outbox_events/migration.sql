BEGIN;

ALTER TABLE "transaction_outbox"
    DROP CONSTRAINT "transaction_outbox_event_type_check",
    ADD CONSTRAINT "transaction_outbox_event_type_check"
        CHECK ("event_type" IN ('transaction.completed', 'product_sale.completed'));

COMMIT;
