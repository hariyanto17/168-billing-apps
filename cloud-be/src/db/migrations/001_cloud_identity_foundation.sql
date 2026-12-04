CREATE TABLE organizations (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations (id),
    code TEXT NOT NULL CHECK (btrim(code) <> ''),
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    business_timezone TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, code),
    UNIQUE (organization_id, id)
);

ALTER TABLE app_users
    ADD COLUMN global_user_id UUID,
    ADD COLUMN organization_id UUID,
    ADD COLUMN cloud_revision BIGINT NOT NULL DEFAULT 0 CHECK (cloud_revision >= 0),
    ADD COLUMN auth_epoch BIGINT NOT NULL DEFAULT 0 CHECK (auth_epoch >= 0),
    ADD CONSTRAINT app_users_global_user_id_key UNIQUE (global_user_id),
    ADD CONSTRAINT app_users_organization_fk
        FOREIGN KEY (organization_id) REFERENCES organizations (id),
    ADD CONSTRAINT app_users_organization_identity_key
        UNIQUE (organization_id, global_user_id),
    ADD CONSTRAINT app_users_global_identity_check CHECK (
        (global_user_id IS NULL AND organization_id IS NULL)
        OR (global_user_id IS NOT NULL AND organization_id IS NOT NULL)
    );

CREATE TABLE user_branch_grants (
    organization_id UUID NOT NULL,
    global_user_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(permissions) = 'array'),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    auth_epoch BIGINT NOT NULL CHECK (auth_epoch >= 0),
    valid_from TIMESTAMPTZ NOT NULL,
    offline_valid_until TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (global_user_id, branch_id),
    CHECK (offline_valid_until >= valid_from),
    FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id)
);

CREATE INDEX user_branch_grants_branch_role_idx
    ON user_branch_grants (branch_id, role);

CREATE TABLE sync_nodes (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches (id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
    token_epoch BIGINT NOT NULL DEFAULT 0 CHECK (token_epoch >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ,
    UNIQUE (branch_id, id)
);

CREATE INDEX sync_nodes_branch_status_idx
    ON sync_nodes (branch_id, status);

CREATE TABLE sync_node_keys (
    id UUID PRIMARY KEY,
    sync_node_id UUID NOT NULL REFERENCES sync_nodes (id),
    public_key_pem TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'rotating', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX sync_node_keys_one_active_key_idx
    ON sync_node_keys (sync_node_id)
    WHERE status = 'active';

CREATE TABLE cashier_devices (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches (id),
    label TEXT NOT NULL CHECK (btrim(label) <> ''),
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ,
    UNIQUE (branch_id, id)
);

CREATE INDEX cashier_devices_branch_status_idx
    ON cashier_devices (branch_id, status);

CREATE TABLE device_enrollments (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches (id),
    code_digest BYTEA NOT NULL UNIQUE CHECK (octet_length(code_digest) = 32),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX device_enrollments_pending_expiry_idx
    ON device_enrollments (expires_at)
    WHERE consumed_at IS NULL;

CREATE TABLE user_change_log (
    cursor BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations (id),
    global_user_id UUID NOT NULL,
    branch_id UUID,
    revision BIGINT NOT NULL CHECK (revision >= 0),
    change_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id)
);

CREATE INDEX user_change_log_org_cursor_idx
    ON user_change_log (organization_id, cursor);

CREATE TABLE configuration_releases (
    release_id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    version BIGINT NOT NULL CHECK (version > 0),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    payload JSONB NOT NULL,
    payload_sha256 BYTEA NOT NULL CHECK (octet_length(payload_sha256) = 32),
    signature BYTEA NOT NULL,
    published_by UUID,
    published_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (branch_id, version),
    UNIQUE (branch_id, release_id),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    FOREIGN KEY (organization_id, published_by)
        REFERENCES app_users (organization_id, global_user_id)
);

CREATE FUNCTION reject_configuration_release_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Configuration releases are immutable';
END;
$$;

CREATE TRIGGER configuration_releases_are_immutable
BEFORE UPDATE OR DELETE ON configuration_releases
FOR EACH ROW EXECUTE FUNCTION reject_configuration_release_mutation();

CREATE TABLE branch_configuration_state (
    branch_id UUID PRIMARY KEY REFERENCES branches (id),
    latest_release_id UUID,
    latest_version BIGINT NOT NULL DEFAULT 0 CHECK (latest_version >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (latest_version = 0 AND latest_release_id IS NULL)
        OR
        (latest_version > 0 AND latest_release_id IS NOT NULL)
    ),
    FOREIGN KEY (branch_id, latest_release_id)
        REFERENCES configuration_releases (branch_id, release_id)
);

CREATE TABLE branch_configuration_acks (
    branch_id UUID NOT NULL REFERENCES branches (id),
    sync_node_id UUID NOT NULL,
    release_id UUID NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL,
    payload_sha256 BYTEA NOT NULL CHECK (octet_length(payload_sha256) = 32),
    PRIMARY KEY (sync_node_id, release_id),
    FOREIGN KEY (branch_id, sync_node_id)
        REFERENCES sync_nodes (branch_id, id),
    FOREIGN KEY (branch_id, release_id)
        REFERENCES configuration_releases (branch_id, release_id)
);
