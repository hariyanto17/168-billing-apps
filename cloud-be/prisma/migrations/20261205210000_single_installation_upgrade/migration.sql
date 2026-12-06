DO $single_installation_upgrade$
BEGIN
    IF to_regclass('public.organizations') IS NULL THEN
        IF to_regclass('public.cloud_installation') IS NULL
           OR to_regclass('public.installation_devices') IS NULL
           OR to_regclass('public.configuration_state') IS NULL
           OR to_regclass('public.configuration_acks') IS NULL
           OR to_regclass('public.cloud_sync_events') IS NULL
           OR to_regclass('public.branches') IS NOT NULL
           OR to_regclass('public.sync_nodes') IS NOT NULL THEN
            RAISE EXCEPTION
                'Cannot determine whether Cloud schema is ready for single-installation migration.';
        END IF;
        RAISE NOTICE
            'Cloud schema already uses the single-installation model; skipping legacy conversion.';
        RETURN;
    END IF;

    IF (SELECT COUNT(*) FROM "organizations") > 1
       OR (SELECT COUNT(*) FROM "branches") > 1 THEN
        RAISE EXCEPTION
            'Single-installation migration requires at most one organization and one branch.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "cloud_sync_events"
        GROUP BY "sequence"
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot merge Cloud sync streams with duplicate sequence numbers.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "cloud_sync_events"
        GROUP BY "aggregate_id", "aggregate_version"
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot merge Cloud sync streams with duplicate aggregate versions.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "branch_configuration_acks"
        GROUP BY "release_id"
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot merge multiple device acknowledgements for the same configuration release.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "branch_configuration_acks" AS ack
        JOIN "sync_nodes" AS node ON node."id" = ack."sync_node_id"
        WHERE node."cashier_device_id" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Cannot migrate a configuration acknowledgement without a linked cashier device.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "sync_node_keys" AS device_key
        JOIN "sync_nodes" AS node ON node."id" = device_key."sync_node_id"
        WHERE node."cashier_device_id" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Cannot migrate a sync-node key without a linked cashier device.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM "device_enrollments" AS enrollment
        JOIN "sync_nodes" AS node ON node."id" = enrollment."sync_node_id"
        WHERE enrollment."cashier_device_id" IS NOT NULL
          AND enrollment."cashier_device_id" IS DISTINCT FROM node."cashier_device_id"
    ) THEN
        RAISE EXCEPTION
            'Cannot migrate an enrollment whose cashier device conflicts with its sync node.';
    END IF;
 

CREATE TABLE "cloud_installation" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "installation_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unregistered',
    "active_device_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6),
    CONSTRAINT "cloud_installation_pkey" PRIMARY KEY ("id")
);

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

CREATE TABLE "configuration_state" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "installation_id" UUID NOT NULL,
    "latest_release_id" UUID,
    "latest_version" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "configuration_state_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "configuration_acks" (
    "installation_id" UUID NOT NULL,
    "release_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "applied_at" TIMESTAMPTZ(6) NOT NULL,
    "payload_sha256" BYTEA NOT NULL,
    CONSTRAINT "configuration_acks_pkey" PRIMARY KEY ("installation_id","release_id")
);

INSERT INTO "installation_devices" (
    "id", "installation_id", "label", "status", "token_epoch",
    "created_at", "last_seen_at"
)
SELECT device."id", branch."id", device."label", device."status",
       COALESCE(node."token_epoch", 0),
       device."created_at", device."last_seen_at"
FROM "cashier_devices" AS device
JOIN "branches" AS branch ON branch."id" = device."branch_id"
LEFT JOIN "sync_nodes" AS node
    ON node."cashier_device_id" = device."id"
   AND node."branch_id" = branch."id";

INSERT INTO "installation_device_keys" (
    "id", "device_id", "public_key_pem", "status", "created_at",
    "expires_at", "revoked_at"
)
SELECT device_key."id", node."cashier_device_id",
       device_key."public_key_pem", device_key."status",
       device_key."created_at", device_key."expires_at",
       device_key."revoked_at"
FROM "sync_node_keys" AS device_key
JOIN "sync_nodes" AS node ON node."id" = device_key."sync_node_id"
WHERE node."cashier_device_id" IS NOT NULL;

INSERT INTO "cloud_installation" (
    "id", "installation_id", "status", "active_device_id", "created_at", "last_seen_at"
)
SELECT 1, branch."id",
       CASE WHEN active_node."cashier_device_id" IS NULL
            THEN 'unregistered' ELSE 'active' END,
       active_node."cashier_device_id", branch."created_at",
       (SELECT MAX(node."last_seen_at")
        FROM "sync_nodes" AS node
        WHERE node."branch_id" = branch."id")
FROM "branches" AS branch
LEFT JOIN LATERAL (
    SELECT node."cashier_device_id"
    FROM "sync_nodes" AS node
    WHERE node."branch_id" = branch."id" AND node."status" = 'active'
      AND node."cashier_device_id" IS NOT NULL
    ORDER BY node."last_seen_at" DESC NULLS LAST, node."created_at" DESC
    LIMIT 1
) AS active_node ON TRUE;

INSERT INTO "configuration_state" (
    "id", "installation_id", "latest_release_id", "latest_version", "updated_at"
)
SELECT 1, state."branch_id", state."latest_release_id",
       state."latest_version", state."updated_at"
FROM "branch_configuration_state" AS state;

INSERT INTO "configuration_acks" (
    "installation_id", "release_id", "device_id", "applied_at", "payload_sha256"
)
SELECT ack."branch_id", ack."release_id", node."cashier_device_id",
       ack."applied_at", ack."payload_sha256"
FROM "branch_configuration_acks" AS ack
JOIN "sync_nodes" AS node ON node."id" = ack."sync_node_id"
WHERE node."cashier_device_id" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "app_users" DROP CONSTRAINT "app_users_organization_fk";

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "user_branch_grants" DROP CONSTRAINT "user_branch_grants_organization_id_global_user_id_fkey";

-- DropForeignKey
ALTER TABLE "user_branch_grants" DROP CONSTRAINT "user_branch_grants_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "sync_nodes" DROP CONSTRAINT "sync_nodes_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "sync_nodes" DROP CONSTRAINT "sync_nodes_device_fk";

-- DropForeignKey
ALTER TABLE "sync_node_keys" DROP CONSTRAINT "sync_node_keys_sync_node_id_fkey";

-- DropForeignKey
ALTER TABLE "cashier_devices" DROP CONSTRAINT "cashier_devices_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "device_enrollments" DROP CONSTRAINT "device_enrollments_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "device_enrollments" DROP CONSTRAINT "device_enrollments_device_fk";

-- DropForeignKey
ALTER TABLE "device_enrollments" DROP CONSTRAINT "device_enrollments_sync_node_fk";

-- DropForeignKey
ALTER TABLE "user_change_log" DROP CONSTRAINT "user_change_log_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "user_change_log" DROP CONSTRAINT "user_change_log_organization_id_global_user_id_fkey";

-- DropForeignKey
ALTER TABLE "user_change_log" DROP CONSTRAINT "user_change_log_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "configuration_releases" DROP CONSTRAINT "configuration_releases_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "configuration_releases" DROP CONSTRAINT "configuration_releases_organization_id_published_by_fkey";

-- DropForeignKey
ALTER TABLE "branch_configuration_state" DROP CONSTRAINT "branch_configuration_state_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "branch_configuration_state" DROP CONSTRAINT "branch_configuration_state_branch_id_latest_release_id_fkey";

-- DropForeignKey
ALTER TABLE "branch_configuration_acks" DROP CONSTRAINT "branch_configuration_acks_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "branch_configuration_acks" DROP CONSTRAINT "branch_configuration_acks_branch_id_sync_node_id_fkey";

-- DropForeignKey
ALTER TABLE "branch_configuration_acks" DROP CONSTRAINT "branch_configuration_acks_branch_id_release_id_fkey";

-- DropForeignKey
ALTER TABLE "user_activation_tokens" DROP CONSTRAINT "user_activation_tokens_organization_id_global_user_id_fkey";

-- DropForeignKey
ALTER TABLE "user_activation_tokens" DROP CONSTRAINT "user_activation_tokens_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "auth_audit_log" DROP CONSTRAINT "auth_audit_log_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "auth_audit_log" DROP CONSTRAINT "auth_audit_log_organization_id_subject_global_user_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_sync_events" DROP CONSTRAINT "cloud_sync_events_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_sync_events" DROP CONSTRAINT "cloud_sync_events_branch_id_device_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_sync_events" DROP CONSTRAINT "cloud_sync_events_branch_id_sync_node_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_transactions" DROP CONSTRAINT "cloud_transactions_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_transactions" DROP CONSTRAINT "cloud_transactions_branch_id_device_id_fkey";

-- DropForeignKey
ALTER TABLE "cloud_transactions" DROP CONSTRAINT "cloud_transactions_branch_id_sync_node_id_fkey";

-- DropIndex
DROP INDEX "app_users_organization_identity_key";

-- DropIndex
DROP INDEX "user_change_log_org_cursor_idx";

-- DropIndex
DROP INDEX "configuration_releases_branch_id_version_key";

-- DropIndex
DROP INDEX "configuration_releases_branch_id_release_id_key";

-- DropIndex
DROP INDEX "user_activation_tokens_id_organization_id_global_user_id_branch";

-- DropIndex
DROP INDEX "auth_audit_log_org_created_idx";

-- DropIndex
DROP INDEX "cloud_sync_events_branch_received_idx";

-- DropIndex
DROP INDEX "cloud_sync_events_sync_node_id_sequence_key";

-- DropIndex
DROP INDEX "cloud_sync_events_sync_node_id_aggregate_id_aggregate_version_k";

-- DropIndex
DROP INDEX "cloud_transactions_branch_end_time_idx";

-- DropIndex
DROP INDEX "cloud_transactions_branch_status_idx";

-- AlterTable
ALTER TABLE "app_users" DROP COLUMN "organization_id",
ADD COLUMN     "offline_valid_until" TIMESTAMPTZ(6),
ADD COLUMN     "permissions" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "valid_from" TIMESTAMPTZ(6);

UPDATE "app_users" AS app_user
SET "role" = grant_row."role",
    "permissions" = grant_row."permissions",
    "is_active" = app_user."is_active" AND grant_row."is_active",
    "cloud_revision" = grant_row."revision",
    "auth_epoch" = grant_row."auth_epoch",
    "activation_status" = CASE
        WHEN grant_row."is_active" THEN 'active' ELSE 'pending'
    END,
    "valid_from" = grant_row."valid_from",
    "offline_valid_until" = grant_row."offline_valid_until"
FROM "user_branch_grants" AS grant_row
WHERE app_user."global_user_id" = grant_row."global_user_id";

-- AlterTable
ALTER TABLE "device_enrollments"
ADD COLUMN "device_id" UUID,
ADD COLUMN "installation_id" UUID;

UPDATE "device_enrollments" AS enrollment
SET "installation_id" = enrollment."branch_id",
    "device_id" = COALESCE(
        enrollment."cashier_device_id",
        (
            SELECT node."cashier_device_id"
            FROM "sync_nodes" AS node
            WHERE node."id" = enrollment."sync_node_id"
        )
    );

UPDATE "device_enrollments"
SET "installation_id" = "branch_id"
WHERE "installation_id" IS NULL;

ALTER TABLE "device_enrollments"
ALTER COLUMN "installation_id" SET NOT NULL,
DROP COLUMN "branch_id",
DROP COLUMN "cashier_device_id",
DROP COLUMN "sync_node_id";

-- AlterTable
ALTER TABLE "user_change_log" DROP COLUMN "branch_id",
DROP COLUMN "organization_id";

-- AlterTable
ALTER TABLE "configuration_releases"
ADD COLUMN "installation_id" UUID;

UPDATE "configuration_releases"
SET "installation_id" = "branch_id";

ALTER TABLE "configuration_releases"
ALTER COLUMN "installation_id" SET NOT NULL,
DROP COLUMN "branch_id",
DROP COLUMN "organization_id";

-- AlterTable
ALTER TABLE "user_activation_tokens" DROP COLUMN "branch_id",
DROP COLUMN "organization_id";

-- AlterTable
ALTER TABLE "auth_audit_log" DROP COLUMN "organization_id";

-- AlterTable
ALTER TABLE "cloud_sync_events"
ADD COLUMN "installation_id" UUID;

UPDATE "cloud_sync_events"
SET "installation_id" = "branch_id";

ALTER TABLE "cloud_sync_events"
ALTER COLUMN "installation_id" SET NOT NULL,
DROP COLUMN "branch_id",
DROP COLUMN "organization_id",
DROP COLUMN "sync_node_id";

-- AlterTable
ALTER TABLE "cloud_transactions"
ADD COLUMN "installation_id" UUID;

UPDATE "cloud_transactions"
SET "installation_id" = "branch_id";

ALTER TABLE "cloud_transactions"
ALTER COLUMN "installation_id" SET NOT NULL,
DROP COLUMN "branch_id",
DROP COLUMN "organization_id",
DROP COLUMN "sync_node_id";

-- DropTable
DROP TABLE "organizations";

-- DropTable
DROP TABLE "branches";

-- DropTable
DROP TABLE "user_branch_grants";

-- DropTable
DROP TABLE "sync_nodes";

-- DropTable
DROP TABLE "sync_node_keys";

-- DropTable
DROP TABLE "cashier_devices";

-- DropTable
DROP TABLE "branch_configuration_state";

-- DropTable
DROP TABLE "branch_configuration_acks";

-- CreateIndex
CREATE UNIQUE INDEX "cloud_installation_installation_id_key" ON "cloud_installation"("installation_id");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_installation_active_device_key" ON "cloud_installation"("active_device_id");

-- CreateIndex
CREATE INDEX "installation_devices_installation_status_idx" ON "installation_devices"("installation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "installation_devices_installation_id_id_key" ON "installation_devices"("installation_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_state_installation_id_key" ON "configuration_state"("installation_id");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_state_latest_release_key" ON "configuration_state"("latest_release_id");

-- CreateIndex
CREATE INDEX "user_change_log_cursor_idx" ON "user_change_log"("cursor");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_version_key" ON "configuration_releases"("version");

-- CreateIndex
CREATE INDEX "auth_audit_log_created_idx" ON "auth_audit_log"("created_at" DESC);

-- CreateIndex
CREATE INDEX "cloud_sync_events_received_idx" ON "cloud_sync_events"("received_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_installation_sequence_key" ON "cloud_sync_events"("installation_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "cloud_sync_events_installation_aggregate_version_key" ON "cloud_sync_events"("installation_id", "aggregate_id", "aggregate_version");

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
ALTER TABLE "auth_audit_log" ADD CONSTRAINT "auth_audit_log_subject_global_user_id_fkey" FOREIGN KEY ("subject_global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_sync_events" ADD CONSTRAINT "cloud_sync_events_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cloud_transactions" ADD CONSTRAINT "cloud_transactions_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "cloud_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

END;
$single_installation_upgrade$;

