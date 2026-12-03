CREATE TABLE billing_sessions (
    id UUID PRIMARY KEY,
    table_id TEXT NOT NULL CHECK (btrim(table_id) <> ''),
    relay_number INTEGER NOT NULL CHECK (relay_number > 0),
    location TEXT NOT NULL CHECK (location = 'vip2'),
    status TEXT NOT NULL CHECK (
        status IN ('starting', 'active', 'stopping', 'completed', 'cancelled')
    ),
    cashier_name TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    payment_type TEXT NOT NULL CHECK (
        payment_type IN ('tunai', 'qris', 'bb')
    ),
    payment_option TEXT NOT NULL CHECK (payment_option IN ('now', 'later')),
    selected_promo_id TEXT,
    pricing_snapshot JSONB NOT NULL,
    billing_rule_snapshot JSONB NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    scheduled_end_at TIMESTAMPTZ,
    stop_requested_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER CHECK (duration_seconds >= 0),
    total_amount NUMERIC(14, 2) CHECK (total_amount >= 0),
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE UNIQUE INDEX billing_sessions_one_live_per_table_idx
    ON billing_sessions (table_id)
    WHERE status IN ('starting', 'active', 'stopping');

CREATE INDEX billing_sessions_status_updated_idx
    ON billing_sessions (status, updated_at);

CREATE TABLE relay_states (
    table_id TEXT PRIMARY KEY CHECK (btrim(table_id) <> ''),
    relay_number INTEGER NOT NULL CHECK (relay_number > 0),
    location TEXT NOT NULL CHECK (location = 'vip2'),
    relay_on BOOLEAN NOT NULL DEFAULT FALSE,
    is_occupied BOOLEAN NOT NULL DEFAULT FALSE,
    occupancy_status TEXT NOT NULL CHECK (
        occupancy_status IN ('vacant', 'starting', 'occupied', 'stopping', 'fault')
    ),
    billing_session_id UUID REFERENCES billing_sessions (id),
    end_time TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (is_occupied = (billing_session_id IS NOT NULL)),
    CHECK (occupancy_status <> 'vacant' OR relay_on = FALSE)
);

CREATE INDEX relay_states_billing_session_idx
    ON relay_states (billing_session_id)
    WHERE billing_session_id IS NOT NULL;

CREATE TABLE transactions (
    id UUID PRIMARY KEY,
    billing_session_id UUID NOT NULL UNIQUE
        REFERENCES billing_sessions (id),
    table_id TEXT NOT NULL,
    relay_number INTEGER NOT NULL CHECK (relay_number > 0),
    location TEXT NOT NULL CHECK (location = 'vip2'),
    cashier_name TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    payment_type TEXT NOT NULL CHECK (
        payment_type IN ('tunai', 'qris', 'bb')
    ),
    payment_option TEXT NOT NULL CHECK (payment_option IN ('now', 'later')),
    payment_status TEXT NOT NULL CHECK (
        payment_status IN ('unpaid', 'partial', 'paid')
    ),
    pricing_type TEXT NOT NULL CHECK (pricing_type IN ('hourly', 'promo')),
    promo_id TEXT,
    total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount >= 0),
    pricing_snapshot JSONB NOT NULL,
    billing_rule_snapshot JSONB NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_time >= start_time)
);

CREATE INDEX transactions_created_at_idx
    ON transactions (created_at DESC);

CREATE INDEX transactions_payment_status_idx
    ON transactions (payment_status, created_at DESC);

CREATE TABLE payments (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transactions (id),
    payment_type TEXT NOT NULL CHECK (payment_type IN ('tunai', 'qris')),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX payments_transaction_id_idx
    ON payments (transaction_id, created_at);

CREATE TABLE legacy_relay_state_imports (
    source_path TEXT PRIMARY KEY,
    source_sha256 TEXT NOT NULL,
    payload JSONB NOT NULL,
    record_count INTEGER NOT NULL CHECK (record_count >= 0),
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
