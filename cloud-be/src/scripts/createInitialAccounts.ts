import "dotenv/config";
import argon2 from "argon2";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

const createInitialAdmin = async (): Promise<void> => {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.PGHOST !== "127.0.0.1" ||
    process.env.PGDATABASE !== "api_relay_cloud_test"
  ) {
    throw new Error(
      "Cloud administrator bootstrap is restricted to the configured Development database."
    );
  }

  const password = process.env.CLOUD_BOOTSTRAP_ADMIN_PASSWORD;
  const email = (process.env.CLOUD_BOOTSTRAP_ADMIN_EMAIL || "admin@local.test")
    .trim()
    .toLowerCase();
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error(
      "Set CLOUD_BOOTSTRAP_ADMIN_PASSWORD to a 12-128 character password before creating the Cloud administrator."
    );
  }

  const existing = await prisma.appUser.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    console.info("Cloud administrator account already exists; left unchanged.");
    return;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });
  try {
    await prisma.appUser.create({
      data: {
        name: "Cloud Administrator",
        email,
        passwordHash,
        role: "admin",
        isActive: true,
      },
    });
    console.info("Cloud administrator account created.");
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const concurrent = await prisma.appUser.findUnique({
        where: { email },
        select: { id: true },
      });
      if (concurrent) {
        console.info("Cloud administrator account already exists; left unchanged.");
        return;
      }
    }
    throw error;
  }
};

createInitialAdmin()
  .catch((error: unknown) => {
    console.error(
      `[Auth] Initial administrator setup failed (${error instanceof Error ? error.message : "unknown error"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
