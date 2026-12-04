CREATE SEQUENCE local_sync_event_sequence AS BIGINT;

CREATE TABLE transaction_outbox (
    event_id UUID PRIMARY KEY,
    sequence BIGINT NOT NULL UNIQUE CHECK (sequence > 0),
    event_type TEXT NOT NULL CHECK (event_type = 'transaction.completed'),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    aggregate_id UUID NOT NULL,
    aggregate_version BIGINT NOT NULL CHECK (aggregate_version > 0),
    occurred_at TIMESTAMPTZ NOT NULL,
    payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('pending', 'acknowledged', 'blocked')),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_attempted_at TIMESTAMPTZ,
    last_error_code TEXT,
    acknowledged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (aggregate_id, event_type, aggregate_version),
    CHECK (
        (sync_status = 'acknowledged' AND acknowledged_at IS NOT NULL)
        OR
        (sync_status <> 'acknowledged' AND acknowledged_at IS NULL)
    )
);

CREATE INDEX transaction_outbox_pending_idx
    ON transaction_outbox (next_attempt_at, sequence)
    WHERE sync_status = 'pending';

CREATE INDEX transaction_outbox_aggregate_idx
    ON transaction_outbox (aggregate_id, aggregate_version);
