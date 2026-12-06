DO $single_installation_upgrade$
BEGIN
    IF to_regclass('public.organizations') IS NULL THEN
        IF to_regclass('public.local_installation') IS NULL
           OR to_regclass('public.active_configuration') IS NULL
           OR to_regclass('public.configuration_releases') IS NULL
           OR to_regclass('public.transactions') IS NULL
           OR to_regclass('public.branches') IS NOT NULL
           OR to_regclass('public.sync_nodes') IS NOT NULL THEN
            RAISE EXCEPTION
                'Cannot determine whether Local schema is ready for single-installation migration.';
        END IF;
        RAISE NOTICE
            'Local schema already uses the single-installation model; skipping legacy conversion.';
        RETURN;
    END IF;

    IF (SELECT COUNT(*) FROM "organizations") > 1
       OR (SELECT COUNT(*) FROM "branches") > 1 THEN
        RAISE EXCEPTION
            'Single-installation migration requires at most one organization and one branch.';
    END IF;
    IF EXISTS (SELECT 1 FROM "configuration_releases")
       AND NOT EXISTS (
           SELECT 1
           FROM "local_installation" AS installation
           JOIN "branches" AS branch
             ON branch."id" = installation."branch_id"
           WHERE installation."id" = 1
       ) THEN
        RAISE EXCEPTION
            'Cannot migrate configuration releases without the matching Local installation record.';
    END IF;
 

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

-- DropForeignKey
ALTER TABLE "app_users" DROP CONSTRAINT "app_users_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "billing_sessions" DROP CONSTRAINT "billing_sessions_branch_fk";

-- DropForeignKey
ALTER TABLE "billing_sessions" DROP CONSTRAINT "billing_sessions_device_fk";

-- DropForeignKey
ALTER TABLE "billing_sessions" DROP CONSTRAINT "billing_sessions_user_fk";

-- DropForeignKey
ALTER TABLE "billing_sessions" DROP CONSTRAINT "billing_sessions_configuration_fk";

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "cashier_devices" DROP CONSTRAINT "cashier_devices_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "configuration_releases" DROP CONSTRAINT "configuration_releases_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "active_configuration" DROP CONSTRAINT "active_configuration_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "active_configuration" DROP CONSTRAINT "active_configuration_branch_id_release_id_fkey";

-- DropForeignKey
ALTER TABLE "local_activation_records" DROP CONSTRAINT "local_activation_records_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "local_installation" DROP CONSTRAINT "local_installation_organization_id_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "local_installation" DROP CONSTRAINT "local_installation_branch_id_sync_node_id_fkey";

-- DropForeignKey
ALTER TABLE "local_installation" DROP CONSTRAINT "local_installation_device_fk";

-- DropForeignKey
ALTER TABLE "sync_nodes" DROP CONSTRAINT "sync_nodes_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "sync_nodes" DROP CONSTRAINT "sync_nodes_device_fk";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_branch_fk";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_device_fk";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_user_fk";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_configuration_fk";

-- DropForeignKey
ALTER TABLE "user_branch_grants" DROP CONSTRAINT "user_branch_grants_organization_id_global_user_id_fkey";

-- DropForeignKey
ALTER TABLE "user_branch_grants" DROP CONSTRAINT "user_branch_grants_organization_id_branch_id_fkey";

-- DropIndex
DROP INDEX "app_users_organization_identity_key";

-- DropIndex
DROP INDEX "configuration_releases_branch_id_version_key";

-- DropIndex
DROP INDEX "configuration_releases_branch_id_release_id_key";

-- AlterTable
ALTER TABLE "app_users" DROP COLUMN "organization_id";

-- AlterTable
ALTER TABLE "billing_sessions" DROP COLUMN "branch_id",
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
ALTER TABLE "active_configuration" DROP CONSTRAINT "active_configuration_pkey",
DROP COLUMN "branch_id",
ADD COLUMN     "id" SMALLINT NOT NULL DEFAULT 1,
ADD CONSTRAINT "active_configuration_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "local_activation_records" DROP COLUMN "branch_id";

-- AlterTable
ALTER TABLE "local_installation" ADD COLUMN "installation_id" UUID;

UPDATE "local_installation"
SET "installation_id" = "branch_id";

ALTER TABLE "local_installation"
DROP COLUMN "branch_id",
DROP COLUMN "organization_id",
DROP COLUMN "sync_node_id",
ALTER COLUMN "id" SET DEFAULT 1;

-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "branch_id",
DROP COLUMN "organization_id";

INSERT INTO "local_user_authorizations" (
    "global_user_id", "role", "permissions", "revision", "auth_epoch",
    "valid_from", "offline_valid_until", "signed_payload", "applied_at",
    "is_active"
)
SELECT grant_row."global_user_id", grant_row."role", grant_row."permissions",
       grant_row."revision", grant_row."auth_epoch", grant_row."valid_from",
       grant_row."offline_valid_until", grant_row."signed_payload",
       grant_row."applied_at", grant_row."is_active"
FROM "user_branch_grants" AS grant_row;

-- DropTable
DROP TABLE "branches";

-- DropTable
DROP TABLE "cashier_devices";

-- DropTable
DROP TABLE "organizations";

-- DropTable
DROP TABLE "sync_nodes";

-- DropTable
DROP TABLE "user_branch_grants";

-- CreateIndex
CREATE UNIQUE INDEX "configuration_releases_installation_version_key" ON "configuration_releases"("installation_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "active_configuration_release_id_key" ON "active_configuration"("release_id");

-- CreateIndex
CREATE UNIQUE INDEX "local_installation_installation_id_key" ON "local_installation"("installation_id");

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_user_fk" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_sessions" ADD CONSTRAINT "billing_sessions_configuration_fk" FOREIGN KEY ("configuration_release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "configuration_releases" ADD CONSTRAINT "configuration_releases_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "local_installation"("installation_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "active_configuration" ADD CONSTRAINT "active_configuration_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "local_user_authorizations" ADD CONSTRAINT "local_user_authorizations_global_user_id_fkey" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_fk" FOREIGN KEY ("global_user_id") REFERENCES "app_users"("global_user_id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_configuration_fk" FOREIGN KEY ("configuration_release_id") REFERENCES "configuration_releases"("release_id") ON DELETE NO ACTION ON UPDATE CASCADE;

END;
$single_installation_upgrade$;

