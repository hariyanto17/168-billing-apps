CREATE TABLE billing_session_pricing_revisions (
    billing_session_id UUID NOT NULL
        REFERENCES billing_sessions (id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    effective_at TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('session_start', 'extension')),
    pricing_snapshot JSONB NOT NULL,
    billing_rule_snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (billing_session_id, revision)
);

INSERT INTO billing_session_pricing_revisions (
    billing_session_id, revision, effective_at, reason,
    pricing_snapshot, billing_rule_snapshot
)
SELECT id, 1, started_at, 'session_start',
       pricing_snapshot, billing_rule_snapshot
FROM billing_sessions
ON CONFLICT (billing_session_id, revision) DO NOTHING;

CREATE INDEX billing_session_pricing_revisions_effective_idx
    ON billing_session_pricing_revisions (billing_session_id, effective_at DESC);
