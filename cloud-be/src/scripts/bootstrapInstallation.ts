import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../db/prisma";
import { seedInstallationTables } from "../services/configurationService";
import type { CloudPrincipal } from "../services/authService";

const run = async (): Promise<void> => {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.PGHOST !== "127.0.0.1" ||
    process.env.PGDATABASE !== "api_relay_cloud_test"
  ) {
    throw new Error(
      "Cloud installation bootstrap is restricted to api_relay_cloud_test."
    );
  }
  const email = (process.env.CLOUD_BOOTSTRAP_ADMIN_EMAIL || "admin@local.test")
    .trim()
    .toLowerCase();
  const password = process.env.CLOUD_BOOTSTRAP_ADMIN_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("CLOUD_BOOTSTRAP_ADMIN_EMAIL is invalid.");
  }
  let admin = await prisma.appUser.findUnique({
    where: { email },
  });
  if (!admin) {
    if (!password || password.length < 6 || password.length > 128) {
      throw new Error(
        "Set CLOUD_BOOTSTRAP_ADMIN_PASSWORD to a 6-128 character password."
      );
    }
    admin = await prisma.appUser.create({
      data: {
        name: "Cloud Administrator",
        email,
        passwordHash: await argon2.hash(password, {
          type: argon2.argon2id,
        }),
        role: "admin",
        isActive: true,
      },
    });
  }
  await prisma.cloudInstallation.upsert({
    where: { id: 1 },
    create: {},
    update: {},
  });
  const principal: CloudPrincipal = {
    id: admin.id.toString(),
    globalUserId: admin.globalUserId,
    name: admin.name,
    email: admin.email,
    role: "admin",
    authEpoch: Number(admin.authEpoch),
    isActive: admin.isActive,
  };
  const result = await seedInstallationTables(principal);
  console.info(
    `Cloud installation ready with ${result.release.configuration.tables?.length ?? 0} tables in release #${result.release.version}.`
  );
};

run()
  .catch((error: unknown) => {
    console.error(
      `[Cloud bootstrap] Failed (${error instanceof Error ? error.message : "unknown"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
