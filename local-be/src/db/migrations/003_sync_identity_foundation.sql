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

CREATE TABLE sync_nodes (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches (id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (branch_id, id)
);

CREATE TABLE cashier_devices (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches (id),
    label TEXT NOT NULL CHECK (btrim(label) <> ''),
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ,
    UNIQUE (branch_id, id)
);

CREATE TABLE local_installation (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    organization_id UUID,
    branch_id UUID,
    sync_node_id UUID,
    enrollment_status TEXT NOT NULL DEFAULT 'unregistered'
        CHECK (enrollment_status IN ('unregistered', 'pending', 'active', 'revoked')),
    enrolled_at TIMESTAMPTZ,
    CHECK (
        (organization_id IS NULL AND branch_id IS NULL AND sync_node_id IS NULL)
        OR
        (organization_id IS NOT NULL AND branch_id IS NOT NULL AND sync_node_id IS NOT NULL)
    ),
    CHECK (
        (enrollment_status = 'unregistered'
            AND organization_id IS NULL AND branch_id IS NULL AND sync_node_id IS NULL)
        OR
        (enrollment_status <> 'unregistered'
            AND organization_id IS NOT NULL AND branch_id IS NOT NULL AND sync_node_id IS NOT NULL)
    ),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    FOREIGN KEY (branch_id, sync_node_id)
        REFERENCES sync_nodes (branch_id, id)
);

INSERT INTO local_installation (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE app_users
    ADD COLUMN global_user_id UUID,
    ADD COLUMN organization_id UUID REFERENCES organizations (id),
    ADD COLUMN cloud_revision BIGINT NOT NULL DEFAULT 0 CHECK (cloud_revision >= 0),
    ADD COLUMN auth_epoch BIGINT NOT NULL DEFAULT 0 CHECK (auth_epoch >= 0);

ALTER TABLE app_users
    ADD CONSTRAINT app_users_global_user_id_key UNIQUE (global_user_id),
    ADD CONSTRAINT app_users_organization_identity_key
        UNIQUE (organization_id, global_user_id),
    ADD CONSTRAINT app_users_global_identity_check CHECK (
        (global_user_id IS NULL AND organization_id IS NULL)
        OR
        (global_user_id IS NOT NULL AND organization_id IS NOT NULL)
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
    signed_payload BYTEA NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (global_user_id, branch_id),
    CHECK (offline_valid_until >= valid_from),
    FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id)
);

CREATE INDEX user_branch_grants_branch_role_idx
    ON user_branch_grants (branch_id, role);

CREATE TABLE configuration_releases (
    release_id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    version BIGINT NOT NULL CHECK (version > 0),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    payload JSONB NOT NULL,
    payload_sha256 BYTEA NOT NULL CHECK (octet_length(payload_sha256) = 32),
    signature BYTEA NOT NULL,
    published_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (branch_id, version),
    UNIQUE (branch_id, release_id),
    FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id)
);

CREATE TABLE active_configuration (
    branch_id UUID PRIMARY KEY REFERENCES branches (id),
    release_id UUID NOT NULL,
    activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (branch_id, release_id)
        REFERENCES configuration_releases (branch_id, release_id)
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

ALTER TABLE billing_sessions
    ADD COLUMN organization_id UUID,
    ADD COLUMN branch_id UUID,
    ADD COLUMN device_id UUID,
    ADD COLUMN global_user_id UUID,
    ADD COLUMN configuration_release_id UUID,
    ADD CONSTRAINT billing_sessions_identity_pair_check CHECK (
        (organization_id IS NULL AND branch_id IS NULL)
        OR
        (organization_id IS NOT NULL AND branch_id IS NOT NULL)
    ),
    ADD CONSTRAINT billing_sessions_branch_fk
        FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    ADD CONSTRAINT billing_sessions_device_fk
        FOREIGN KEY (branch_id, device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT billing_sessions_user_fk
        FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id),
    ADD CONSTRAINT billing_sessions_configuration_fk
        FOREIGN KEY (branch_id, configuration_release_id)
        REFERENCES configuration_releases (branch_id, release_id);

ALTER TABLE transactions
    ADD COLUMN organization_id UUID,
    ADD COLUMN branch_id UUID,
    ADD COLUMN device_id UUID,
    ADD COLUMN global_user_id UUID,
    ADD COLUMN configuration_release_id UUID,
    ADD CONSTRAINT transactions_identity_pair_check CHECK (
        (organization_id IS NULL AND branch_id IS NULL)
        OR
        (organization_id IS NOT NULL AND branch_id IS NOT NULL)
    ),
    ADD CONSTRAINT transactions_branch_fk
        FOREIGN KEY (organization_id, branch_id)
        REFERENCES branches (organization_id, id),
    ADD CONSTRAINT transactions_device_fk
        FOREIGN KEY (branch_id, device_id)
        REFERENCES cashier_devices (branch_id, id),
    ADD CONSTRAINT transactions_user_fk
        FOREIGN KEY (organization_id, global_user_id)
        REFERENCES app_users (organization_id, global_user_id),
    ADD CONSTRAINT transactions_configuration_fk
        FOREIGN KEY (branch_id, configuration_release_id)
        REFERENCES configuration_releases (branch_id, release_id);
