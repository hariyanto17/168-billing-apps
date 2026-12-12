-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "app_users" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "global_user_id" UUID,
    "organization_id" UUID,
    "cloud_revision" BIGINT NOT NULL DEFAULT 0,
    "auth_epoch" BIGINT NOT NULL DEFAULT 0,
    "session_epoch" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_sessions" (
    "id" UUID NOT NULL,
    "table_id" TEXT NOT NULL,
    "relay_number" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "cashier_name" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "payment_type" TEXT NOT NULL,
    "payment_option" TEXT NOT NULL,
    "selected_promo_id" TEXT,
    "pricing_snapshot" JSONB NOT NULL,
    "billing_rule_snapshot" JSONB NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_end_at" TIMESTAMPTZ(6),
    "stop_requested_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "duration_seconds" INTEGER,
    "total_amount" DECIMAL(14,2),
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organization_id" UUID,
    "branch_id" UUID,
    "device_id" UUID,
    "global_user_id" UUID,
    "configuration_release_id" UUID,

    CONSTRAINT "billing_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_session_pricing_revisions" (
    "billing_session_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "effective_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT NOT NULL,
    "pricing_snapshot" JSONB NOT NULL,
    "billing_rule_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_session_pricing_revisions_pkey" PRIMARY KEY ("billing_session_id","revision")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "business_timezone" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cashier_devices" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6),

    CONSTRAINT "cashier_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuration_releases" (
    "release_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "version" BIGINT NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "payload_sha256" BYTEA NOT NULL,
    "signature" BYTEA NOT NULL,
    "published_at" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuration_releases_pkey" PRIMARY KEY ("release_id")
);

-- CreateTable
CREATE TABLE "active_configuration" (
    "branch_id" UUID NOT NULL,
    "release_id" UUID NOT NULL,
    "activated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "active_configuration_pkey" PRIMARY KEY ("branch_id")
);

-- CreateTable
CREATE TABLE "local_activation_records" (
    "activation_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "completed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_activation_records_pkey" PRIMARY KEY ("activation_id")
);

-- CreateTable
CREATE TABLE "local_auth_audit_log" (
    "id" UUID NOT NULL,
    "app_user_id" BIGINT,
    "event_type" TEXT NOT NULL,
    "credential_version" BIGINT,
    "sync_status" TEXT NOT NULL DEFAULT 'pending',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "local_auth_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "local_authorization_state" (
    "id" SMALLINT NOT NULL,
    "last_cloud_authorized_at" TIMESTAMPTZ(6),
    "offline_lease_expires_at" TIMESTAMPTZ(6),
    "policy_version" BIGINT NOT NULL DEFAULT 0,
    "last_server_time_at" TIMESTAMPTZ(6),
    "clock_rollback_detected" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_authorization_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "local_installation" (
    "id" SMALLINT NOT NULL,
    "organization_id" UUID,
    "branch_id" UUID,
    "sync_node_id" UUID,
    "enrollment_status" TEXT NOT NULL DEFAULT 'unregistered',
    "enrolled_at" TIMESTAMPTZ(6),
    "device_id" UUID,
    "device_private_key_ciphertext" BYTEA,
    "enrollment_request_id" UUID,
    "pending_enrollment_request_id" UUID,
    "pending_device_private_key_ciphertext" BYTEA,
    "pending_device_public_key" TEXT,

    CONSTRAINT "local_installation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "local_user_credentials" (
    "app_user_id" BIGINT NOT NULL,
    "password_verifier" TEXT NOT NULL,
    "credential_version" BIGINT NOT NULL DEFAULT 1,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "local_user_credentials_pkey" PRIMARY KEY ("app_user_id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "payment_type" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relay_states" (
    "table_id" TEXT NOT NULL,
    "relay_number" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "relay_on" BOOLEAN NOT NULL DEFAULT false,
    "is_occupied" BOOLEAN NOT NULL DEFAULT false,
    "occupancy_status" TEXT NOT NULL,
    "billing_session_id" UUID,
    "end_time" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relay_states_pkey" PRIMARY KEY ("table_id")
);

-- CreateTable
CREATE TABLE "sync_nodes" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cashier_device_id" UUID,

    CONSTRAINT "sync_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "billing_session_id" UUID NOT NULL,
    "table_id" TEXT NOT NULL,
    "relay_number" INTEGER NOT NULL,
    "location" TEXT NOT NULL,
    "cashier_name" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "start_time" TIMESTAMPTZ(6) NOT NULL,
    "end_time" TIMESTAMPTZ(6) NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "payment_type" TEXT NOT NULL,
    "payment_option" TEXT NOT NULL,
    "payment_status" TEXT NOT NULL,
    "pricing_type" TEXT NOT NULL,
    "promo_id" TEXT,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "pricing_snapshot" JSONB NOT NULL,
    "billing_rule_snapshot" JSONB NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organization_id" UUID,
    "branch_id" UUID,
    "device_id" UUID,
    "global_user_id" UUID,
    "configuration_release_id" UUID,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_outbox" (
    "event_id" UUID NOT NULL,
    "sequence" BIGINT NOT NULL,
    "event_type" TEXT NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "aggregate_version" BIGINT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "payload" JSONB NOT NULL,
    "sync_status" TEXT NOT NULL DEFAULT 'pending',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_attempted_at" TIMESTAMPTZ(6),
    "last_error_code" TEXT,
    "acknowledged_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_outbox_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "user_branch_grants" (
    "organization_id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "revision" BIGINT NOT NULL,
    "auth_epoch" BIGINT NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "offline_valid_until" TIMESTAMPTZ(6) NOT NULL,
    "signed_payload" BYTEA NOT NULL,
    "applied_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_branch_grants_pkey" PRIMARY KEY ("global_user_id","branch_id")
);

-- CreateTable
CREATE TABLE "legacy_relay_state_imports" (
    "source_path" TEXT NOT NULL,
    "source_sha256" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "record_count" INTEGER NOT NULL,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legacy_relay_state_imports_pkey" PRIMARY KEY ("source_path")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_users_email_key" ON "app_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_global_user_id_key" ON "app_users"("global_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_organization_identity_key" ON "app_users"("organization_id", "global_user_id");

-- CreateIndex
CREATE INDEX "billing_sessions_status_updated_idx" ON "billing_sessions"("status", "updated_at");

-- CreateIndex
CREATE INDEX "billing_session_pricing_revisions_effective_idx" ON "billing_session_pricing_revisions"("billing_session_id", "effective_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_code_key" ON "branches"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_id_key" ON "branches"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "cashier_devices_branch_id_id_key" ON "cashier_devices"("branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_branch_id_version_key" ON "configuration_releases"("branch_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_branch_id_release_id_key" ON "configuration_releases"("branch_id", "release_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_activation_records_request_id_key" ON "local_activation_records"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_activation_records_activation_id_global_user_id_key" ON "local_activation_records"("activation_id", "global_user_id");

-- CreateIndex
CREATE INDEX "payments_transaction_id_idx" ON "payments"("transaction_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sync_nodes_device_key" ON "sync_nodes"("cashier_device_id");

-- CreateIndex
CREATE UNIQUE INDEX "sync_nodes_branch_id_id_key" ON "sync_nodes"("branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_billing_session_id_key" ON "transactions"("billing_session_id");

-- CreateIndex
CREATE INDEX "transactions_created_at_idx" ON "transactions"("created_at" DESC);

-- CreateIndex
CREATE INDEX "transactions_payment_status_idx" ON "transactions"("payment_status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "transaction_outbox_sequence_key" ON "transaction_outbox"("sequence");

-- CreateIndex
CREATE INDEX "transaction_outbox_aggregate_idx" ON "transaction_outbox"("aggregate_id", "aggregate_version");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_outbox_aggregate_id_event_type_aggregate_versio_key" ON "transaction_outbox"("aggregate_id", "event_type", "aggregate_version");

-- CreateIndex
CREATE INDEX "user_branch_grants_branch_role_idx" ON "user_branch_grants"("branch_id", "role");

-- CreateIndex
CREATE INDEX "local_user_branch_grants_branch_active_idx" ON "user_branch_grants"("branch_id", "is_active", "role");

-- AddForeignKey
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_branch_fk" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_device_fk" FOREIGN KEY ("branch_id", "device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_user_fk" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_configuration_fk" FOREIGN KEY ("branch_id", "configuration_release_id") REFERENCES "configuration_releases"("branch_id", "release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "billing_session_pricing_revisions" ADD CONSTRAINT "billing_session_pricing_revisions_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cashier_devices" ADD CONSTRAINT "cashier_devices_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "active_configuration" ADD CONSTRAINT "active_configuration_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "active_configuration" ADD CONSTRAINT "active_configuration_branch_id_release_id_fkey" FOREIGN KEY ("branch_id", "release_id") REFERENCES "configuration_releases"("branch_id", "release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_activation_records" ADD CONSTRAINT "local_activation_records_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_auth_audit_log" ADD CONSTRAINT "local_auth_audit_log_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_installation" ADD CONSTRAINT "local_installation_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_installation" ADD CONSTRAINT "local_installation_branch_id_sync_node_id_fkey" FOREIGN KEY ("branch_id", "sync_node_id") REFERENCES "sync_nodes"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_installation" ADD CONSTRAINT "local_installation_device_fk" FOREIGN KEY ("branch_id", "device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_user_credentials" ADD CONSTRAINT "local_user_credentials_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "relay_states" ADD CONSTRAINT "relay_states_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_nodes" ADD CONSTRAINT "sync_nodes_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_nodes" ADD CONSTRAINT "sync_nodes_device_fk" FOREIGN KEY ("branch_id", "cashier_device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_branch_fk" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_device_fk" FOREIGN KEY ("branch_id", "device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_fk" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_configuration_fk" FOREIGN KEY ("branch_id", "configuration_release_id") REFERENCES "configuration_releases"("branch_id", "release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_branch_grants" ADD CONSTRAINT "user_branch_grants_organization_id_global_user_id_fkey" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_branch_grants" ADD CONSTRAINT "user_branch_grants_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "app_users"
  ADD CHECK ("role" IN ('admin', 'employee')),
  ADD CHECK ("cloud_revision" >= 0),
  ADD CHECK ("auth_epoch" >= 0),
  ADD CHECK ("session_epoch" >= 0),
  ADD CHECK (
    ("global_user_id" IS NULL AND "organization_id" IS NULL)
    OR ("global_user_id" IS NOT NULL AND "organization_id" IS NOT NULL)
  );

ALTER TABLE "billing_sessions"
  ADD CHECK (btrim("table_id") <> ''),
  ADD CHECK ("relay_number" > 0),
  ADD CHECK ("location" = 'vip2'),
  ADD CHECK ("status" IN ('starting', 'active', 'stopping', 'completed', 'cancelled')),
  ADD CHECK ("payment_type" IN ('tunai', 'qris', 'bb')),
  ADD CHECK ("payment_option" IN ('now', 'later')),
  ADD CHECK ("duration_seconds" IS NULL OR "duration_seconds" >= 0),
  ADD CHECK ("total_amount" IS NULL OR "total_amount" >= 0),
  ADD CHECK ("ended_at" IS NULL OR "ended_at" >= "started_at"),
  ADD CHECK (
    ("organization_id" IS NULL AND "branch_id" IS NULL)
    OR ("organization_id" IS NOT NULL AND "branch_id" IS NOT NULL)
  );

CREATE UNIQUE INDEX "billing_sessions_one_live_per_table_idx"
  ON "billing_sessions"("table_id")
  WHERE "status" IN ('starting', 'active', 'stopping');

ALTER TABLE "billing_session_pricing_revisions"
  ADD CHECK ("revision" > 0),
  ADD CHECK ("reason" IN ('session_start', 'extension'));

ALTER TABLE "branches"
  ADD CHECK (btrim("code") <> ''),
  ADD CHECK (btrim("name") <> '');

ALTER TABLE "cashier_devices"
  ADD CHECK (btrim("label") <> ''),
  ADD CHECK ("status" IN ('pending', 'active', 'revoked'));

ALTER TABLE "configuration_releases"
  ADD CHECK ("version" > 0),
  ADD CHECK ("schema_version" > 0),
  ADD CHECK (octet_length("payload_sha256") = 32);

CREATE FUNCTION reject_configuration_release_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Configuration releases are immutable';
END;
$$;

CREATE TRIGGER configuration_releases_are_immutable
BEFORE UPDATE OR DELETE ON "configuration_releases"
FOR EACH ROW EXECUTE FUNCTION reject_configuration_release_mutation();

ALTER TABLE "local_authorization_state"
  ADD CHECK ("id" = 1),
  ADD CHECK ("policy_version" >= 0),
  ADD CHECK (
    ("last_cloud_authorized_at" IS NULL AND "offline_lease_expires_at" IS NULL)
    OR (
      "last_cloud_authorized_at" IS NOT NULL
      AND "offline_lease_expires_at" IS NOT NULL
      AND "offline_lease_expires_at" >= "last_cloud_authorized_at"
    )
  );

ALTER TABLE "local_installation"
  ADD CHECK ("id" = 1),
  ADD CHECK ("enrollment_status" IN ('unregistered', 'pending', 'active', 'revoked')),
  ADD CHECK (
    ("organization_id" IS NULL AND "branch_id" IS NULL AND "sync_node_id" IS NULL)
    OR (
      "organization_id" IS NOT NULL
      AND "branch_id" IS NOT NULL
      AND "sync_node_id" IS NOT NULL
    )
  ),
  ADD CHECK (
    (
      "enrollment_status" = 'unregistered'
      AND "organization_id" IS NULL
      AND "branch_id" IS NULL
      AND "sync_node_id" IS NULL
    )
    OR (
      "enrollment_status" <> 'unregistered'
      AND "organization_id" IS NOT NULL
      AND "branch_id" IS NOT NULL
      AND "sync_node_id" IS NOT NULL
    )
  ),
  ADD CHECK (
    ("enrollment_status" = 'unregistered' AND "device_id" IS NULL)
    OR ("enrollment_status" <> 'unregistered' AND "device_id" IS NOT NULL)
  ),
  ADD CHECK (
    (
      "pending_enrollment_request_id" IS NULL
      AND "pending_device_private_key_ciphertext" IS NULL
      AND "pending_device_public_key" IS NULL
    )
    OR (
      "pending_enrollment_request_id" IS NOT NULL
      AND "pending_device_private_key_ciphertext" IS NOT NULL
      AND "pending_device_public_key" IS NOT NULL
    )
  );

ALTER TABLE "local_user_credentials"
  ADD CHECK ("credential_version" > 0);

ALTER TABLE "local_auth_audit_log"
  ADD CHECK (
    "event_type" IN (
      'activation_completed',
      'password_changed',
      'password_reset_applied',
      'authorization_revoked'
    )
  ),
  ADD CHECK ("sync_status" IN ('pending', 'acknowledged')),
  ADD CHECK (jsonb_typeof("metadata") = 'object');

CREATE INDEX "local_auth_audit_pending_idx"
  ON "local_auth_audit_log"("occurred_at")
  WHERE "sync_status" = 'pending';

ALTER TABLE "organizations"
  ADD CHECK (btrim("name") <> '');

ALTER TABLE "payments"
  ADD CHECK ("payment_type" IN ('tunai', 'qris')),
  ADD CHECK ("amount" >= 0);

ALTER TABLE "legacy_relay_state_imports"
  ADD CHECK ("record_count" >= 0);

ALTER TABLE "relay_states"
  ADD CHECK (btrim("table_id") <> ''),
  ADD CHECK ("relay_number" > 0),
  ADD CHECK ("location" = 'vip2'),
  ADD CHECK ("occupancy_status" IN ('vacant', 'starting', 'occupied', 'stopping', 'fault')),
  ADD CHECK ("is_occupied" = ("billing_session_id" IS NOT NULL)),
  ADD CHECK ("occupancy_status" <> 'vacant' OR "relay_on" = false);

CREATE INDEX "relay_states_billing_session_idx"
  ON "relay_states"("billing_session_id")
  WHERE "billing_session_id" IS NOT NULL;

ALTER TABLE "sync_nodes"
  ADD CHECK ("status" IN ('pending', 'active', 'revoked'));

ALTER TABLE "transactions"
  ADD CHECK ("relay_number" > 0),
  ADD CHECK ("location" = 'vip2'),
  ADD CHECK ("duration_seconds" >= 0),
  ADD CHECK ("payment_type" IN ('tunai', 'qris', 'bb')),
  ADD CHECK ("payment_option" IN ('now', 'later')),
  ADD CHECK ("payment_status" IN ('unpaid', 'partial', 'paid')),
  ADD CHECK ("pricing_type" IN ('hourly', 'promo')),
  ADD CHECK ("total_amount" >= 0),
  ADD CHECK ("end_time" >= "start_time"),
  ADD CHECK (
    ("organization_id" IS NULL AND "branch_id" IS NULL)
    OR ("organization_id" IS NOT NULL AND "branch_id" IS NOT NULL)
  );

CREATE SEQUENCE "local_sync_event_sequence" AS BIGINT;

ALTER TABLE "transaction_outbox"
  ADD CHECK ("sequence" > 0),
  ADD CHECK ("event_type" = 'transaction.completed'),
  ADD CHECK ("schema_version" > 0),
  ADD CHECK ("aggregate_version" > 0),
  ADD CHECK (jsonb_typeof("payload") = 'object'),
  ADD CHECK ("sync_status" IN ('pending', 'acknowledged', 'blocked')),
  ADD CHECK ("attempt_count" >= 0),
  ADD CHECK (
    ("sync_status" = 'acknowledged' AND "acknowledged_at" IS NOT NULL)
    OR ("sync_status" <> 'acknowledged' AND "acknowledged_at" IS NULL)
  );

CREATE INDEX "transaction_outbox_pending_idx"
  ON "transaction_outbox"("next_attempt_at", "sequence")
  WHERE "sync_status" = 'pending';
