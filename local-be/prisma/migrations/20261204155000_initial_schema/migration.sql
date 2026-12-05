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
CREATE TABLE "configuration_releases" (
    "release_id" UUID NOT NULL,
    "installation_id" UUID NOT NULL,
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
    "id" SMALLINT NOT NULL DEFAULT 1,
    "release_id" UUID NOT NULL,
    "activated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "active_configuration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "local_activation_records" (
    "activation_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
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
    "id" SMALLINT NOT NULL DEFAULT 1,
    "installation_id" UUID,
    "device_id" UUID,
    "enrollment_status" TEXT NOT NULL DEFAULT 'unregistered',
    "enrolled_at" TIMESTAMPTZ(6),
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
CREATE TABLE "local_user_authorizations" (
    "global_user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "revision" BIGINT NOT NULL,
    "auth_epoch" BIGINT NOT NULL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "offline_valid_until" TIMESTAMPTZ(6) NOT NULL,
    "signed_payload" BYTEA NOT NULL,
    "applied_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "local_user_authorizations_pkey" PRIMARY KEY ("global_user_id")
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
CREATE INDEX "billing_sessions_status_updated_idx" ON "billing_sessions"("status", "updated_at");

-- CreateIndex
CREATE INDEX "billing_session_pricing_revisions_effective_idx" ON "billing_session_pricing_revisions"("billing_session_id", "effective_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_installation_version_key" ON "configuration_releases"("installation_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "active_configuration_release_id_key" ON "active_configuration"("release_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_activation_records_request_id_key" ON "local_activation_records"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_activation_records_activation_id_global_user_id_key" ON "local_activation_records"("activation_id", "global_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_installation_installation_id_key" ON "local_installation"("installation_id");

-- CreateIndex
CREATE INDEX "payments_transaction_id_idx" ON "payments"("transaction_id", "created_at");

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

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_user_fk" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_configuration_fk" FOREIGN KEY ("configuration_release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_session_pricing_revisions" ADD CONSTRAINT "billing_session_pricing_revisions_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "local_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "active_configuration" ADD CONSTRAINT "active_configuration_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_auth_audit_log" ADD CONSTRAINT "local_auth_audit_log_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_user_credentials" ADD CONSTRAINT "local_user_credentials_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_user_authorizations" ADD CONSTRAINT "local_user_authorizations_global_user_id_fkey" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "relay_states" ADD CONSTRAINT "relay_states_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_billing_session_id_fkey" FOREIGN KEY ("billing_session_id") REFERENCES "billing_sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_fk" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_configuration_fk" FOREIGN KEY ("configuration_release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE CASCADE;
