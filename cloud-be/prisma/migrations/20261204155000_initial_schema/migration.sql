-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "app_users" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "role" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "global_user_id" UUID,
    "organization_id" UUID,
    "cloud_revision" BIGINT NOT NULL DEFAULT 0,
    "auth_epoch" BIGINT NOT NULL DEFAULT 0,
    "activation_status" TEXT NOT NULL DEFAULT 'legacy',
    "session_epoch" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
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
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_branch_grants_pkey" PRIMARY KEY ("global_user_id","branch_id")
);

-- CreateTable
CREATE TABLE "sync_nodes" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "token_epoch" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6),
    "cashier_device_id" UUID,

    CONSTRAINT "sync_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_node_keys" (
    "id" UUID NOT NULL,
    "sync_node_id" UUID NOT NULL,
    "public_key_pem" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "sync_node_keys_pkey" PRIMARY KEY ("id")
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
CREATE TABLE "device_enrollments" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "code_digest" BYTEA NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enrollment_request_id" UUID,
    "cashier_device_id" UUID,
    "sync_node_id" UUID,
    "public_key_sha256" BYTEA,

    CONSTRAINT "device_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_change_log" (
    "cursor" BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    "organization_id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
    "branch_id" UUID,
    "revision" BIGINT NOT NULL,
    "change_payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_change_log_pkey" PRIMARY KEY ("cursor")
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
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuration_releases_pkey" PRIMARY KEY ("release_id")
);

-- CreateTable
CREATE TABLE "branch_configuration_state" (
    "branch_id" UUID NOT NULL,
    "latest_release_id" UUID,
    "latest_version" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branch_configuration_state_pkey" PRIMARY KEY ("branch_id")
);

-- CreateTable
CREATE TABLE "branch_configuration_acks" (
    "branch_id" UUID NOT NULL,
    "sync_node_id" UUID NOT NULL,
    "release_id" UUID NOT NULL,
    "applied_at" TIMESTAMPTZ(6) NOT NULL,
    "payload_sha256" BYTEA NOT NULL,

    CONSTRAINT "branch_configuration_acks_pkey" PRIMARY KEY ("sync_node_id","release_id")
);

-- CreateTable
CREATE TABLE "user_activation_tokens" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "token_digest" BYTEA NOT NULL,
    "request_id" UUID,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_activation_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_audit_log" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "actor_user_id" BIGINT,
    "subject_global_user_id" UUID,
    "action" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cloud_sync_events" (
    "event_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "sync_node_id" UUID NOT NULL,
    "sequence" BIGINT NOT NULL,
    "event_type" TEXT NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "aggregate_version" BIGINT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "payload" JSONB NOT NULL,
    "payload_sha256" BYTEA NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cloud_sync_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "cloud_transactions" (
    "transaction_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "sync_node_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "aggregate_version" BIGINT NOT NULL,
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
    "payments" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "source_created_at" TIMESTAMPTZ(6) NOT NULL,
    "source_updated_at" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cloud_transactions_pkey" PRIMARY KEY ("transaction_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_users_email_key" ON "app_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_global_user_id_key" ON "app_users"("global_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_organization_identity_key" ON "app_users"("organization_id", "global_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_code_key" ON "branches"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_id_key" ON "branches"("organization_id", "id");

-- CreateIndex
CREATE INDEX "user_branch_grants_branch_role_idx" ON "user_branch_grants"("branch_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "sync_nodes_device_key" ON "sync_nodes"("cashier_device_id");

-- CreateIndex
CREATE INDEX "sync_nodes_branch_status_idx" ON "sync_nodes"("branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sync_nodes_branch_id_id_key" ON "sync_nodes"("branch_id", "id");

-- CreateIndex
CREATE INDEX "cashier_devices_branch_status_idx" ON "cashier_devices"("branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "cashier_devices_branch_id_id_key" ON "cashier_devices"("branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "device_enrollments_code_digest_key" ON "device_enrollments"("code_digest");

-- CreateIndex
CREATE UNIQUE INDEX "device_enrollments_request_id_key" ON "device_enrollments"("enrollment_request_id");

-- CreateIndex
CREATE INDEX "user_change_log_org_cursor_idx" ON "user_change_log"("organization_id", "cursor");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_branch_id_version_key" ON "configuration_releases"("branch_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_branch_id_release_id_key" ON "configuration_releases"("branch_id", "release_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_activation_tokens_token_digest_key" ON "user_activation_tokens"("token_digest");

-- CreateIndex
CREATE UNIQUE INDEX "user_activation_tokens_id_organization_id_global_user_id_branch" ON "user_activation_tokens"("id", "organization_id", "global_user_id", "branch_id");

-- CreateIndex
CREATE INDEX "auth_audit_log_org_created_idx" ON "auth_audit_log"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "cloud_sync_events_branch_received_idx" ON "cloud_sync_events"("branch_id", "received_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_sync_node_id_sequence_key" ON "cloud_sync_events"("sync_node_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_sync_node_id_aggregate_id_aggregate_version_k" ON "cloud_sync_events"("sync_node_id", "aggregate_id", "aggregate_version");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_transactions_event_id_key" ON "cloud_transactions"("event_id");

-- CreateIndex
CREATE INDEX "cloud_transactions_branch_end_time_idx" ON "cloud_transactions"("branch_id", "end_time" DESC);

-- CreateIndex
CREATE INDEX "cloud_transactions_branch_status_idx" ON "cloud_transactions"("branch_id", "payment_status", "end_time" DESC);

-- AddForeignKey
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_organization_fk" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_branch_grants" ADD CONSTRAINT "user_branch_grants_organization_id_global_user_id_fkey" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_branch_grants" ADD CONSTRAINT "user_branch_grants_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_nodes" ADD CONSTRAINT "sync_nodes_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_nodes" ADD CONSTRAINT "sync_nodes_device_fk" FOREIGN KEY ("branch_id", "cashier_device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_node_keys" ADD CONSTRAINT "sync_node_keys_sync_node_id_fkey" FOREIGN KEY ("sync_node_id") REFERENCES "sync_nodes"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cashier_devices" ADD CONSTRAINT "cashier_devices_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_enrollments" ADD CONSTRAINT "device_enrollments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_enrollments" ADD CONSTRAINT "device_enrollments_device_fk" FOREIGN KEY ("branch_id", "cashier_device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_enrollments" ADD CONSTRAINT "device_enrollments_sync_node_fk" FOREIGN KEY ("branch_id", "sync_node_id") REFERENCES "sync_nodes"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_change_log" ADD CONSTRAINT "user_change_log_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_change_log" ADD CONSTRAINT "user_change_log_organization_id_global_user_id_fkey" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_change_log" ADD CONSTRAINT "user_change_log_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_organization_id_published_by_fkey" FOREIGN KEY ("organization_id", "published_by") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branch_configuration_state" ADD CONSTRAINT "branch_configuration_state_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branch_configuration_state" ADD CONSTRAINT "branch_configuration_state_branch_id_latest_release_id_fkey" FOREIGN KEY ("branch_id", "latest_release_id") REFERENCES "configuration_releases"("branch_id", "release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branch_configuration_acks" ADD CONSTRAINT "branch_configuration_acks_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branch_configuration_acks" ADD CONSTRAINT "branch_configuration_acks_branch_id_sync_node_id_fkey" FOREIGN KEY ("branch_id", "sync_node_id") REFERENCES "sync_nodes"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "branch_configuration_acks" ADD CONSTRAINT "branch_configuration_acks_branch_id_release_id_fkey" FOREIGN KEY ("branch_id", "release_id") REFERENCES "configuration_releases"("branch_id", "release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_activation_tokens" ADD CONSTRAINT "user_activation_tokens_organization_id_global_user_id_fkey" FOREIGN KEY ("organization_id", "global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_activation_tokens" ADD CONSTRAINT "user_activation_tokens_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_activation_tokens" ADD CONSTRAINT "user_activation_tokens_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_organization_id_subject_global_user_id_fkey" FOREIGN KEY ("organization_id", "subject_global_user_id") REFERENCES "app_users"("organization_id", "global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_sync_events" ADD CONSTRAINT "cloud_sync_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_sync_events" ADD CONSTRAINT "cloud_sync_events_branch_id_device_id_fkey" FOREIGN KEY ("branch_id", "device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_sync_events" ADD CONSTRAINT "cloud_sync_events_branch_id_sync_node_id_fkey" FOREIGN KEY ("branch_id", "sync_node_id") REFERENCES "sync_nodes"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_branch_id_device_id_fkey" FOREIGN KEY ("branch_id", "device_id") REFERENCES "cashier_devices"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_branch_id_sync_node_id_fkey" FOREIGN KEY ("branch_id", "sync_node_id") REFERENCES "sync_nodes"("branch_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "cloud_sync_events"("event_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "organizations"
  ADD CHECK (btrim("name") <> '');

ALTER TABLE "branches"
  ADD CHECK (btrim("code") <> ''),
  ADD CHECK (btrim("name") <> '');

ALTER TABLE "app_users"
  ADD CHECK ("role" IN ('admin', 'employee')),
  ADD CHECK (
    ("global_user_id" IS NULL AND "organization_id" IS NULL)
    OR ("global_user_id" IS NOT NULL AND "organization_id" IS NOT NULL)
  ),
  ADD CHECK ("cloud_revision" >= 0),
  ADD CHECK ("auth_epoch" >= 0),
  ADD CHECK ("session_epoch" >= 0),
  ADD CHECK ("activation_status" IN ('legacy', 'pending', 'active')),
  ADD CHECK (
    "activation_status" = 'legacy'
    OR ("global_user_id" IS NOT NULL AND "organization_id" IS NOT NULL)
  );

ALTER TABLE "user_branch_grants"
  ADD CHECK ("role" IN ('admin', 'employee')),
  ADD CHECK (jsonb_typeof("permissions") = 'array'),
  ADD CHECK ("revision" >= 0),
  ADD CHECK ("auth_epoch" >= 0),
  ADD CHECK ("offline_valid_until" >= "valid_from");

ALTER TABLE "sync_nodes"
  ADD CHECK ("status" IN ('pending', 'active', 'revoked')),
  ADD CHECK ("token_epoch" >= 0);

ALTER TABLE "sync_node_keys"
  ADD CHECK ("status" IN ('active', 'rotating', 'revoked'));

CREATE UNIQUE INDEX "sync_node_keys_one_active_key_idx"
  ON "sync_node_keys"("sync_node_id")
  WHERE "status" = 'active';

ALTER TABLE "cashier_devices"
  ADD CHECK (btrim("label") <> ''),
  ADD CHECK ("status" IN ('pending', 'active', 'revoked'));

ALTER TABLE "device_enrollments"
  ADD CHECK (octet_length("code_digest") = 32),
  ADD CHECK (
    "public_key_sha256" IS NULL OR octet_length("public_key_sha256") = 32
  ),
  ADD CHECK (
    ("cashier_device_id" IS NULL AND "sync_node_id" IS NULL)
    OR ("cashier_device_id" IS NOT NULL AND "sync_node_id" IS NOT NULL)
  );

CREATE INDEX "device_enrollments_pending_expiry_idx"
  ON "device_enrollments"("expires_at")
  WHERE "consumed_at" IS NULL;

ALTER TABLE "user_change_log"
  ADD CHECK ("revision" >= 0);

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

ALTER TABLE "branch_configuration_state"
  ADD CHECK ("latest_version" >= 0),
  ADD CHECK (
    ("latest_version" = 0 AND "latest_release_id" IS NULL)
    OR ("latest_version" > 0 AND "latest_release_id" IS NOT NULL)
  );

ALTER TABLE "branch_configuration_acks"
  ADD CHECK (octet_length("payload_sha256") = 32);

ALTER TABLE "user_activation_tokens"
  ADD CHECK (octet_length("token_digest") = 32);

CREATE INDEX "user_activation_tokens_pending_idx"
  ON "user_activation_tokens"("expires_at")
  WHERE "consumed_at" IS NULL;

ALTER TABLE "auth_audit_log"
  ADD CHECK (btrim("action") <> ''),
  ADD CHECK (jsonb_typeof("metadata") = 'object');

ALTER TABLE "cloud_sync_events"
  ADD CHECK ("sequence" > 0),
  ADD CHECK ("event_type" = 'transaction.completed'),
  ADD CHECK ("schema_version" > 0),
  ADD CHECK ("aggregate_version" > 0),
  ADD CHECK (jsonb_typeof("payload") = 'object'),
  ADD CHECK (octet_length("payload_sha256") = 32);

ALTER TABLE "cloud_transactions"
  ADD CHECK ("aggregate_version" > 0),
  ADD CHECK (btrim("table_id") <> ''),
  ADD CHECK ("relay_number" > 0),
  ADD CHECK ("location" = 'vip2'),
  ADD CHECK ("duration_seconds" >= 0),
  ADD CHECK ("payment_type" IN ('tunai', 'qris', 'bb')),
  ADD CHECK ("payment_option" IN ('now', 'later')),
  ADD CHECK ("payment_status" IN ('unpaid', 'partial', 'paid')),
  ADD CHECK ("pricing_type" IN ('hourly', 'promo')),
  ADD CHECK ("total_amount" >= 0),
  ADD CHECK (jsonb_typeof("payments") = 'array'),
  ADD CHECK ("end_time" >= "start_time");
