ALTER TABLE app_users
    ALTER COLUMN password_hash DROP NOT NULL,
    ADD COLUMN activation_status TEXT NOT NULL DEFAULT 'legacy'
        CHECK (activation_status IN ('legacy', 'pending', 'active')),
    ADD CONSTRAINT app_users_activation_identity_check CHECK (
        activation_status = 'legacy'
        OR (global_user_id IS NOT NULL AND organization_id IS NOT NULL)
    );

ALTER TABLE user_branch_grants
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE sync_nodes
    ADD COLUMN cashier_device_id UUID,
    ADD CONSTRAINT sync_nodes_device_fk
        FOREIGN KEY (branch_id, cashier_device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT sync_nodes_device_key UNIQUE (cashier_device_id);

ALTER TABLE device_enrollments
    ADD COLUMN enrollment_request_id UUID,
    ADD COLUMN cashier_device_id UUID,
    ADD COLUMN sync_node_id UUID,
    ADD COLUMN public_key_sha256 BYTEA
        CHECK (public_key_sha256 IS NULL OR octet_length(public_key_sha256) = 32),
    ADD CONSTRAINT device_enrollments_request_id_key UNIQUE (enrollment_request_id),
    ADD CONSTRAINT device_enrollments_device_fk
        FOREIGN KEY (branch_id, cashier_device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT device_enrollments_sync_node_fk
        FOREIGN KEY (branch_id, sync_node_id)
        REFERENCES sync_nodes (branch_id, id),
    ADD CONSTRAINT device_enrollments_result_pair_check CHECK (
        (cashier_device_id IS NULL AND sync_node_id IS NULL)
        OR (cashier_device_id IS NOT NULL AND sync_node_id IS NOT NULL)
    );

CREATE TABLE user_activation_tokens (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    global_user_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    token_digest BYTEA NOT NULL UNIQUE
        CHECK (octet_length(token_digest) = 32),
    request_id UUID,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_by BIGINT NOT NULL REFERENCES app_users (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id, organization_id, global_user_id, branch_id),
    FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id)
);

CREATE INDEX user_activation_tokens_pending_idx
    ON user_activation_tokens (expires_at)
    WHERE consumed_at IS NULL;

CREATE TABLE auth_audit_log (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations (id),
    actor_user_id BIGINT REFERENCES app_users (id),
    subject_global_user_id UUID,
    action TEXT NOT NULL CHECK (btrim(action) <> ''),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(metadata) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (organization_id, subject_global_user_id)
        REFERENCES app_users (organization_id, global_user_id)
);

CREATE INDEX auth_audit_log_org_created_idx
    ON auth_audit_log (organization_id, created_at DESC);
