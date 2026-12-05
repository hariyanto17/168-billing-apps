import "dotenv/config";
import argon2 from "argon2";
import { randomUUID } from "crypto";
import { prisma } from "../db/prisma";
import { seedInstallationTables } from "../services/configurationService";
import type { CloudPrincipal } from "../services/authService";

const guardStaging = (): void => {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.CLOUD_ENVIRONMENT !== "staging" ||
    process.env.PGHOST !== "127.0.0.1" ||
    process.env.PGPORT !== "5432" ||
    process.env.PGDATABASE !== "api_relay_cloud"
  ) {
    throw new Error(
      "Staging bootstrap requires database api_relay_cloud on 127.0.0.1:5432."
    );
  }
};

const run = async (): Promise<void> => {
  guardStaging();
  const email = (
    process.env.CLOUD_BOOTSTRAP_ADMIN_EMAIL || "admin@local.test"
  ).trim().toLowerCase();
  const password = process.env.CLOUD_BOOTSTRAP_ADMIN_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("CLOUD_BOOTSTRAP_ADMIN_EMAIL is invalid.");
  }
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error(
      "Set CLOUD_BOOTSTRAP_ADMIN_PASSWORD to a 12-128 character password."
    );
  }
  const existing = await prisma.appUser.findUnique({ where: { email } });
  const admin =
    existing ??
    (await prisma.appUser.create({
      data: {
        name: "Cloud Administrator",
        email,
        passwordHash: await argon2.hash(password, {
          type: argon2.argon2id,
        }),
        role: "admin",
        isActive: true,
        globalUserId: randomUUID(),
      },
    }));
  if (admin.role !== "admin" || !admin.isActive) {
    throw new Error("The staging administrator must be active.");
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
  await seedInstallationTables(principal);
};

run()
  .catch((error: unknown) => {
    console.error(
      `[Staging bootstrap] Failed (${error instanceof Error ? error.message : "unknown"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
