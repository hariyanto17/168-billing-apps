ALTER TABLE local_installation
    ADD COLUMN device_id UUID,
    ADD COLUMN device_private_key_ciphertext BYTEA,
    ADD COLUMN enrollment_request_id UUID,
    ADD COLUMN pending_enrollment_request_id UUID,
    ADD COLUMN pending_device_private_key_ciphertext BYTEA,
    ADD COLUMN pending_device_public_key TEXT,
    ADD CONSTRAINT local_installation_device_fk
        FOREIGN KEY (branch_id, device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT local_installation_device_state_check CHECK (
        (enrollment_status = 'unregistered' AND device_id IS NULL)
        OR (enrollment_status <> 'unregistered' AND device_id IS NOT NULL)
    ),
    ADD CONSTRAINT local_installation_pending_key_pair_check CHECK (
        (pending_enrollment_request_id IS NULL
            AND pending_device_private_key_ciphertext IS NULL
            AND pending_device_public_key IS NULL)
        OR
        (pending_enrollment_request_id IS NOT NULL
            AND pending_device_private_key_ciphertext IS NOT NULL
            AND pending_device_public_key IS NOT NULL)
    );

ALTER TABLE sync_nodes
    ADD COLUMN cashier_device_id UUID,
    ADD CONSTRAINT sync_nodes_device_fk
        FOREIGN KEY (branch_id, cashier_device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT sync_nodes_device_key UNIQUE (cashier_device_id);

ALTER TABLE user_branch_grants
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE local_user_credentials (
    app_user_id BIGINT PRIMARY KEY REFERENCES app_users (id) ON DELETE CASCADE,
    password_verifier TEXT NOT NULL,
    credential_version BIGINT NOT NULL DEFAULT 1
        CHECK (credential_version > 0),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE local_authorization_state (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    last_cloud_authorized_at TIMESTAMPTZ,
    offline_lease_expires_at TIMESTAMPTZ,
    policy_version BIGINT NOT NULL DEFAULT 0 CHECK (policy_version >= 0),
    last_server_time_at TIMESTAMPTZ,
    clock_rollback_detected BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (last_cloud_authorized_at IS NULL AND offline_lease_expires_at IS NULL)
        OR
        (last_cloud_authorized_at IS NOT NULL
            AND offline_lease_expires_at IS NOT NULL
            AND offline_lease_expires_at >= last_cloud_authorized_at)
    )
);

INSERT INTO local_authorization_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE local_auth_audit_log (
    id UUID PRIMARY KEY,
    app_user_id BIGINT REFERENCES app_users (id),
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'activation_completed',
            'password_changed',
            'password_reset_applied',
            'authorization_revoked'
        )
    ),
    credential_version BIGINT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('pending', 'acknowledged')),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE TABLE local_activation_records (
    activation_id UUID PRIMARY KEY,
    request_id UUID NOT NULL UNIQUE,
    global_user_id UUID NOT NULL,
    branch_id UUID NOT NULL REFERENCES branches (id),
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (activation_id, global_user_id)
);

CREATE INDEX local_auth_audit_pending_idx
    ON local_auth_audit_log (occurred_at)
    WHERE sync_status = 'pending';

CREATE INDEX local_user_branch_grants_branch_active_idx
    ON user_branch_grants (branch_id, is_active, role);
