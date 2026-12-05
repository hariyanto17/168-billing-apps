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
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "cloud_revision" BIGINT NOT NULL DEFAULT 0,
    "auth_epoch" BIGINT NOT NULL DEFAULT 0,
    "activation_status" TEXT NOT NULL DEFAULT 'legacy',
    "valid_from" TIMESTAMPTZ(6),
    "offline_valid_until" TIMESTAMPTZ(6),
    "session_epoch" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cloud_installation" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "installation_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unregistered',
    "active_device_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6),

    CONSTRAINT "cloud_installation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "installation_devices" (
    "id" UUID NOT NULL,
    "installation_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "token_epoch" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6),

    CONSTRAINT "installation_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "installation_device_keys" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "public_key_pem" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "installation_device_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_enrollments" (
    "id" UUID NOT NULL,
    "installation_id" UUID NOT NULL,
    "code_digest" BYTEA NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enrollment_request_id" UUID,
    "device_id" UUID,
    "public_key_sha256" BYTEA,

    CONSTRAINT "device_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_change_log" (
    "cursor" BIGSERIAL NOT NULL,
    "global_user_id" UUID NOT NULL,
    "revision" BIGINT NOT NULL,
    "change_payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_change_log_pkey" PRIMARY KEY ("cursor")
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
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuration_releases_pkey" PRIMARY KEY ("release_id")
);

-- CreateTable
CREATE TABLE "configuration_state" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "installation_id" UUID NOT NULL,
    "latest_release_id" UUID,
    "latest_version" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuration_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuration_acks" (
    "installation_id" UUID NOT NULL,
    "release_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "applied_at" TIMESTAMPTZ(6) NOT NULL,
    "payload_sha256" BYTEA NOT NULL,

    CONSTRAINT "configuration_acks_pkey" PRIMARY KEY ("installation_id","release_id")
);

-- CreateTable
CREATE TABLE "user_activation_tokens" (
    "id" UUID NOT NULL,
    "global_user_id" UUID NOT NULL,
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
    "installation_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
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
    "installation_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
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
CREATE UNIQUE INDEX "cloud_installation_installation_id_key" ON "cloud_installation"("installation_id");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_installation_active_device_key" ON "cloud_installation"("active_device_id");

-- CreateIndex
CREATE INDEX "installation_devices_installation_status_idx" ON "installation_devices"("installation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "installation_devices_installation_id_id_key" ON "installation_devices"("installation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "device_enrollments_code_digest_key" ON "device_enrollments"("code_digest");

-- CreateIndex
CREATE UNIQUE INDEX "device_enrollments_request_id_key" ON "device_enrollments"("enrollment_request_id");

-- CreateIndex
CREATE INDEX "user_change_log_cursor_idx" ON "user_change_log"("cursor");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_version_key" ON "configuration_releases"("version");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_state_installation_id_key" ON "configuration_state"("installation_id");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_state_latest_release_key" ON "configuration_state"("latest_release_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_activation_tokens_token_digest_key" ON "user_activation_tokens"("token_digest");

-- CreateIndex
CREATE INDEX "auth_audit_log_created_idx" ON "auth_audit_log"("created_at" DESC);

-- CreateIndex
CREATE INDEX "cloud_sync_events_received_idx" ON "cloud_sync_events"("received_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_installation_sequence_key" ON "cloud_sync_events"("installation_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_installation_aggregate_version_key" ON "cloud_sync_events"("installation_id", "aggregate_id", "aggregate_version");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_transactions_event_id_key" ON "cloud_transactions"("event_id");

-- CreateIndex
CREATE INDEX "cloud_transactions_end_time_idx" ON "cloud_transactions"("end_time" DESC);

-- CreateIndex
CREATE INDEX "cloud_transactions_status_idx" ON "cloud_transactions"("payment_status", "end_time" DESC);

-- AddForeignKey
ALTER TABLE "cloud_installation" ADD CONSTRAINT "cloud_installation_active_device_id_fkey" FOREIGN KEY ("active_device_id") REFERENCES "installation_devices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "installation_devices" ADD CONSTRAINT "installation_devices_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "installation_device_keys" ADD CONSTRAINT "installation_device_keys_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "installation_devices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_enrollments" ADD CONSTRAINT "device_enrollments_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_enrollments" ADD CONSTRAINT "device_enrollments_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "installation_devices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_change_log" ADD CONSTRAINT "user_change_log_global_user_id_fkey" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_state" ADD CONSTRAINT "configuration_state_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_state" ADD CONSTRAINT "configuration_state_latest_release_id_fkey" FOREIGN KEY ("latest_release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_acks" ADD CONSTRAINT "configuration_acks_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "configuration_acks" ADD CONSTRAINT "configuration_acks_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_activation_tokens" ADD CONSTRAINT "user_activation_tokens_global_user_id_fkey" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_activation_tokens" ADD CONSTRAINT "user_activation_tokens_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_subject_global_user_id_fkey" FOREIGN KEY ("subject_global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_sync_events" ADD CONSTRAINT "cloud_sync_events_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "cloud_sync_events"("event_id") ON DELETE NO ACTION ON UPDATE NO ACTION;
