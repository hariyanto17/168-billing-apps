import "dotenv/config";
import { prisma } from "../db/prisma";
import type { CloudPrincipal } from "../services/authService";
import { seedBranchTables } from "../services/configurationService";
import { isStagingBootstrapConfirmed } from "./bootstrapTarget";

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be explicitly provided.`);
  return value;
};

const seedTables = async (): Promise<void> => {
  const isDevelopmentTarget =
    process.env.NODE_ENV === "development" &&
    process.env.PGHOST === "127.0.0.1" &&
    process.env.PGDATABASE === "api_relay_cloud_test";
  const isIsolatedTestTarget =
    process.env.NODE_ENV === "test" &&
    process.env.PGHOST === "127.0.0.1" &&
    process.env.PGDATABASE === "api_relay_cloud_auth_test" &&
    /^[a-z][a-z0-9_]*$/.test(process.env.PGSCHEMA || "");
  if (
    !isDevelopmentTarget &&
    !isIsolatedTestTarget &&
    !isStagingBootstrapConfirmed()
  ) {
    throw new Error(
      "Table seeding is restricted to the configured Development database, an isolated Cloud test schema, or the explicitly confirmed staging database."
    );
  }

  const organizationId = required("CLOUD_BOOTSTRAP_ORGANIZATION_ID");
  const branchId = required("CLOUD_BOOTSTRAP_BRANCH_ID");
  const globalUserId = required("CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID");
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true },
  });
  if (!branch) {
    throw new Error("The explicitly configured branch does not belong to the configured organization.");
  }
  const publisher = await prisma.appUser.findUnique({
    where: { globalUserId },
    select: {
      id: true,
      globalUserId: true,
      organizationId: true,
      name: true,
      email: true,
      role: true,
      authEpoch: true,
      isActive: true,
    },
  });
  if (
    !publisher ||
    publisher.globalUserId !== globalUserId ||
    publisher.organizationId !== organizationId ||
    publisher.role !== "admin" ||
    !publisher.isActive
  ) {
    throw new Error("The configured active organization administrator was not found.");
  }
  const authEpoch = Number(publisher.authEpoch);
  if (!Number.isSafeInteger(authEpoch)) {
    throw new Error("The administrator auth epoch is outside the supported range.");
  }

  const principal: CloudPrincipal = {
    id: publisher.id.toString(),
    globalUserId: publisher.globalUserId,
    organizationId: publisher.organizationId,
    name: publisher.name,
    email: publisher.email,
    role: "admin",
    authEpoch,
    isActive: publisher.isActive,
  };
  const result = await seedBranchTables(principal, branch.id);
  console.info(
    result.changed
      ? `Seeded ${result.release.configuration.tables?.length ?? 0} tables for branch ${branch.id} in configuration release #${result.release.version}.`
      : `Branch ${branch.id} already has the seeded table configuration in release #${result.release.version}.`
  );
};

seedTables()
  .catch((error: unknown) => {
    console.error(
      `[Table seeder] Failed (${error instanceof Error ? error.message : "unknown error"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
