CREATE TABLE cloud_sync_events (
    event_id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    device_id UUID NOT NULL,
    sync_node_id UUID NOT NULL,
    sequence BIGINT NOT NULL CHECK (sequence > 0),
    event_type TEXT NOT NULL CHECK (event_type = 'transaction.completed'),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    aggregate_id UUID NOT NULL,
    aggregate_version BIGINT NOT NULL CHECK (aggregate_version > 0),
    occurred_at TIMESTAMPTZ NOT NULL,
    payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    payload_sha256 BYTEA NOT NULL CHECK (octet_length(payload_sha256) = 32),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sync_node_id, sequence),
    UNIQUE (sync_node_id, aggregate_id, aggregate_version),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    FOREIGN KEY (branch_id, device_id)
        REFERENCES cashier_devices (branch_id, id),
    FOREIGN KEY (branch_id, sync_node_id)
        REFERENCES sync_nodes (branch_id, id)
);

CREATE INDEX cloud_sync_events_branch_received_idx
    ON cloud_sync_events (branch_id, received_at DESC);

CREATE TABLE cloud_transactions (
    transaction_id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    device_id UUID NOT NULL,
    sync_node_id UUID NOT NULL,
    event_id UUID NOT NULL UNIQUE REFERENCES cloud_sync_events (event_id),
    aggregate_version BIGINT NOT NULL CHECK (aggregate_version > 0),
    table_id TEXT NOT NULL CHECK (btrim(table_id) <> ''),
    relay_number INTEGER NOT NULL CHECK (relay_number > 0),
    location TEXT NOT NULL CHECK (location = 'vip2'),
    cashier_name TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    payment_type TEXT NOT NULL CHECK (payment_type IN ('tunai', 'qris', 'bb')),
    payment_option TEXT NOT NULL CHECK (payment_option IN ('now', 'later')),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
    pricing_type TEXT NOT NULL CHECK (pricing_type IN ('hourly', 'promo')),
    promo_id TEXT,
    total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount >= 0),
    pricing_snapshot JSONB NOT NULL,
    billing_rule_snapshot JSONB NOT NULL,
    payments JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(payments) = 'array'),
    note TEXT,
    source_created_at TIMESTAMPTZ NOT NULL,
    source_updated_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    FOREIGN KEY (branch_id, device_id)
        REFERENCES cashier_devices (branch_id, id),
    FOREIGN KEY (branch_id, sync_node_id)
        REFERENCES sync_nodes (branch_id, id),
    CHECK (end_time >= start_time)
);

CREATE INDEX cloud_transactions_branch_end_time_idx
    ON cloud_transactions (branch_id, end_time DESC);

CREATE INDEX cloud_transactions_branch_status_idx
    ON cloud_transactions (branch_id, payment_status, end_time DESC);
