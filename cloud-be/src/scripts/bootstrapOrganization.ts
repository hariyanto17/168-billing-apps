import "dotenv/config";
import { randomUUID } from "crypto";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { isStagingBootstrapTarget } from "./bootstrapTarget";
import type { CloudPrincipal } from "../services/authService";
import { seedBranchTables } from "../services/configurationService";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const adminPermissions = [
  "relay:control",
  "table:transfer",
  "transaction:resolve",
  "users:manage",
  "devices:manage",
  "pricing:manage",
  "reports:read",
];

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be explicitly provided.`);
  return value;
};

const samePermissions = (value: Prisma.JsonValue): boolean =>
  Array.isArray(value) &&
  value.length === adminPermissions.length &&
  value.every((permission, index) => permission === adminPermissions[index]);

const bootstrapOrganization = async (): Promise<void> => {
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
    !isStagingBootstrapTarget()
  ) {
    throw new Error(
      "Cloud organization bootstrap is restricted to the configured Development database, an isolated Cloud test schema, or the explicitly confirmed staging workflow."
    );
  }

  const organizationId = required("CLOUD_BOOTSTRAP_ORGANIZATION_ID");
  const branchId = required("CLOUD_BOOTSTRAP_BRANCH_ID");
  const globalUserId = required("CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID");
  const organizationName = required("CLOUD_BOOTSTRAP_ORGANIZATION_NAME");
  const branchCode = required("CLOUD_BOOTSTRAP_BRANCH_CODE");
  const branchName = required("CLOUD_BOOTSTRAP_BRANCH_NAME");
  const timezone = required("BUSINESS_TIMEZONE");
  const adminEmail = required("CLOUD_BOOTSTRAP_ADMIN_EMAIL").toLowerCase();

  if (![organizationId, branchId, globalUserId].every((id) => uuidPattern.test(id))) {
    throw new Error("Organization, branch, and global user IDs must be explicit UUIDs.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("CLOUD_BOOTSTRAP_ADMIN_EMAIL is invalid.");
  }
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    throw new Error("BUSINESS_TIMEZONE is invalid.");
  }

  await prisma.$transaction(
    async (tx) => {
      // Protect the existing administrator mapping from concurrent bootstrap runs.
      await tx.$queryRaw<Array<{ id: bigint }>>`
        SELECT id FROM app_users
        WHERE lower(email) = ${adminEmail}
        FOR UPDATE
      `;
      const admin = await tx.appUser.findFirst({
        where: { email: { equals: adminEmail, mode: "insensitive" } },
        select: {
          id: true,
          role: true,
          isActive: true,
          passwordHash: true,
          authEpoch: true,
          cloudRevision: true,
          globalUserId: true,
          organizationId: true,
        },
      });
      if (
        !admin ||
        admin.role !== "admin" ||
        !admin.isActive ||
        !admin.passwordHash
      ) {
        throw new Error("The active administrator account is missing or cannot authenticate.");
      }

      const existingOrganization = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { name: true },
      });
      if (existingOrganization && existingOrganization.name !== organizationName) {
        throw new Error("The organization ID is already assigned to different data.");
      }
      if (!existingOrganization) {
        await tx.organization.create({
          data: { id: organizationId, name: organizationName },
        });
      }

      const branchById = await tx.branch.findUnique({
        where: { id: branchId },
        select: {
          organizationId: true,
          code: true,
          name: true,
          businessTimezone: true,
        },
      });
      const branchByCode = await tx.branch.findUnique({
        where: { organizationId_code: { organizationId, code: branchCode } },
        select: { id: true },
      });
      if (
        (branchById &&
          (branchById.organizationId !== organizationId ||
            branchById.code !== branchCode ||
            branchById.name !== branchName ||
            branchById.businessTimezone !== timezone)) ||
        (branchByCode && branchByCode.id !== branchId)
      ) {
        throw new Error("The branch identity is already assigned to different data.");
      }
      if (!branchById) {
        await tx.branch.create({
          data: {
            id: branchId,
            organizationId,
            code: branchCode,
            name: branchName,
            businessTimezone: timezone,
          },
        });
      }

      const alreadyMapped =
        admin.globalUserId === globalUserId &&
        admin.organizationId === organizationId;
      if (
        !alreadyMapped &&
        (admin.globalUserId !== null || admin.organizationId !== null)
      ) {
        throw new Error("The administrator is already mapped to a different identity.");
      }
      const conflictingUser = await tx.appUser.findUnique({
        where: { globalUserId },
        select: { id: true },
      });
      if (conflictingUser && conflictingUser.id !== admin.id) {
        throw new Error("The global administrator identity is already assigned.");
      }

      let revision = admin.cloudRevision;
      if (!alreadyMapped) {
        revision += 1n;
        await tx.appUser.update({
          where: { id: admin.id },
          data: {
            globalUserId,
            organizationId,
            cloudRevision: revision,
          },
        });
      }

      const grant = await tx.userBranchGrant.findUnique({
        where: { globalUserId_branchId: { globalUserId, branchId } },
        select: {
          organizationId: true,
          role: true,
          permissions: true,
          revision: true,
          authEpoch: true,
          isActive: true,
          offlineValidUntil: true,
        },
      });
      if (grant) {
        if (
          grant.organizationId !== organizationId ||
          grant.role !== "admin" ||
          !grant.isActive ||
          !samePermissions(grant.permissions) ||
          grant.authEpoch !== admin.authEpoch ||
          grant.offlineValidUntil <= new Date()
        ) {
          throw new Error("The existing administrator branch authorization conflicts with bootstrap data.");
        }
      } else {
        const now = new Date();
        await tx.userBranchGrant.create({
          data: {
            organizationId,
            globalUserId,
            branchId,
            role: "admin",
            permissions: adminPermissions,
            revision: 1n,
            authEpoch: admin.authEpoch,
            validFrom: now,
            offlineValidUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            isActive: true,
          },
        });
      }

      if (!alreadyMapped) {
        await tx.userChangeLog.create({
          data: {
            organizationId,
            globalUserId,
            branchId,
            revision,
            changePayload: {
              action: "organization_bootstrap",
            },
          },
        });
        await tx.authAuditLog.create({
          data: {
            id: randomUUID(),
            organizationId,
            actorUserId: admin.id,
            subjectGlobalUserId: globalUserId,
            action: "organization.initialized",
            metadata: { branchId },
          },
        });
      }
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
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
    throw new Error("The bootstrap administrator cannot publish the initial table configuration.");
  }
  const authEpoch = Number(publisher.authEpoch);
  if (!Number.isSafeInteger(authEpoch)) {
    throw new Error("The bootstrap administrator auth epoch is outside the supported range.");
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
  const seeded = await seedBranchTables(principal, branchId);
  console.info(
    `Cloud administrator and initial branch are ready; ${seeded.release.configuration.tables?.length ?? 0} tables are configured in release #${seeded.release.version}.`
  );
};

bootstrapOrganization()
  .catch((error: unknown) => {
    console.error(
      `[Auth bootstrap] Failed (${error instanceof Error ? error.message : "unknown error"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
