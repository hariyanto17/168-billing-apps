import { createHash, createPublicKey, verify as verifyBytes } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { getCloudSharedSecret } from "./authService";

interface BillingConfiguration {
  pricingTiers: Array<{ from: string; to: string; price: number }>;
  promos: Array<{
    id: string;
    name: string;
    totalHour: number;
    price: number;
    createdAt: string;
    updatedAt: string;
  }>;
  tables?: Array<{
    id: string;
    name: string;
    switch: number;
    pricingTiers?: Array<{ from: string; to: string; price: number }>;
  }>;
}

const cloudApiBase = (): string => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) throw new Error("CLOUD_API_URL is not configured.");
  const url = new URL(configured);
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("CLOUD_API_URL is invalid.");
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const parseTiers = (
  value: unknown,
  requireEntries = false
): BillingConfiguration["pricingTiers"] => {
  if (
    !Array.isArray(value) ||
    value.length > 100 ||
    (requireEntries && value.length === 0)
  ) {
    throw new Error("Configuration pricing tiers are invalid.");
  }
  return value.map((tier) => {
    if (
      !isRecord(tier) ||
      typeof tier.from !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(tier.from) ||
      typeof tier.to !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(tier.to) ||
      typeof tier.price !== "number" ||
      !Number.isFinite(tier.price) ||
      tier.price < 0
    ) {
      throw new Error("Configuration contains an invalid pricing tier.");
    }
    return { from: tier.from, to: tier.to, price: tier.price };
  });
};

const parseConfiguration = (value: unknown): BillingConfiguration => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.pricingTiers) ||
    !Array.isArray(value.promos)
  ) {
    throw new Error("Configuration payload is invalid.");
  }
  const pricingTiers = parseTiers(value.pricingTiers);
  const promos = value.promos.map((promo) => {
    if (
      !isRecord(promo) ||
      typeof promo.id !== "string" ||
      typeof promo.name !== "string" ||
      typeof promo.totalHour !== "number" ||
      !Number.isFinite(promo.totalHour) ||
      promo.totalHour <= 0 ||
      typeof promo.price !== "number" ||
      !Number.isFinite(promo.price) ||
      promo.price < 0 ||
      typeof promo.createdAt !== "string" ||
      typeof promo.updatedAt !== "string"
    ) {
      throw new Error("Configuration contains an invalid promotion.");
    }
    return {
      id: promo.id,
      name: promo.name,
      totalHour: promo.totalHour,
      price: promo.price,
      createdAt: promo.createdAt,
      updatedAt: promo.updatedAt,
    };
  });
  let tables: BillingConfiguration["tables"];
  if (value.tables !== undefined) {
    if (!Array.isArray(value.tables) || value.tables.length > 50) {
      throw new Error("Configuration contains an invalid table list.");
    }
    tables = value.tables.map((table) => {
      if (
        !isRecord(table) ||
        typeof table.id !== "string" ||
        typeof table.name !== "string" ||
        !Number.isSafeInteger(table.switch) ||
        Number(table.switch) < 1
      ) {
        throw new Error("Configuration contains an invalid table.");
      }
      const pricingTiers =
        table.pricingTiers === undefined
          ? undefined
          : parseTiers(table.pricingTiers, true);
      return {
        id: table.id,
        name: table.name,
        switch: Number(table.switch),
        ...(pricingTiers === undefined ? {} : { pricingTiers }),
      };
    }).sort((a, b) => a.switch - b.switch);
  }
  return { pricingTiers, promos, ...(tables === undefined ? {} : { tables }) };
};

const configurationJson = (
  configuration: BillingConfiguration
): Prisma.InputJsonObject =>
  JSON.parse(JSON.stringify(configuration)) as Prisma.InputJsonObject;

export const getActiveConfiguration = async () => {
  const active = await prisma.activeConfiguration.findUnique({
    where: { id: 1 },
    include: { release: true },
  });
  if (!active) return null;
  return {
    releaseId: active.release.releaseId,
    installationId: active.release.installationId,
    version: Number(active.release.version),
    schemaVersion: active.release.schemaVersion,
    payloadSha256: Buffer.from(active.release.payloadSha256).toString("hex"),
    signature: Buffer.from(active.release.signature).toString("base64url"),
    publishedAt: active.release.publishedAt.toISOString(),
    configuration: parseConfiguration(active.release.payload),
    activatedAt: active.activatedAt,
  };
};

export const synchronizeConfiguration = async (): Promise<void> => {
  const response = await fetch(
    `${cloudApiBase()}/api/sync/configuration`,
    {
      headers: {
        "x-local-cloud-secret": getCloudSharedSecret(),
      },
      signal: AbortSignal.timeout(10_000),
    }
  );
  const body = await response.json().catch(() => ({})) as {
    status?: string;
    code?: string;
    data?: { release?: unknown };
  };
  if (!response.ok || body.status !== "success" || !body.data?.release) {
    if (body.status === "success" && body.data?.release === null) return;
    throw new Error(
      `Cloud configuration request failed (${body.code || response.status}).`
    );
  }
  const release = body.data.release;
  if (
    !isRecord(release) ||
    typeof release.releaseId !== "string" ||
    typeof release.installationId !== "string" ||
    !Number.isSafeInteger(release.version) ||
    Number(release.version) <= 0 ||
    typeof release.payloadSha256 !== "string" ||
    typeof release.signature !== "string" ||
    typeof release.publishedAt !== "string"
  ) {
    throw new Error("Cloud configuration release metadata is invalid.");
  }
  const configuration = parseConfiguration(release.configuration);
  const hashHex = createHash("sha256")
    .update(canonicalJson(configuration))
    .digest("hex");
  if (hashHex !== String(release.payloadSha256).toLowerCase()) {
    throw new Error("Cloud configuration payload digest does not match.");
  }
  const signedMetadata = canonicalJson({
    releaseId: release.releaseId,
    installationId: release.installationId,
    version: release.version,
    schemaVersion: release.schemaVersion,
    publishedAt: release.publishedAt,
    payloadSha256: hashHex,
  });
  const encodedKey = process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64;
  if (!encodedKey) throw new Error("Cloud signing key is not configured.");
  const publicKey = createPublicKey(
    Buffer.from(encodedKey, "base64").toString("utf8")
  );
  const validSignature = verifyBytes(
    "RSA-SHA256",
    Buffer.from(signedMetadata, "utf8"),
    publicKey,
    Buffer.from(String(release.signature), "base64url")
  );
  if (!validSignature) {
    throw new Error("Cloud configuration release signature is invalid.");
  }
  const releaseId = String(release.releaseId);
  const installationId = String(release.installationId);
  const releaseSignature = String(release.signature);
  const publishedAt = String(release.publishedAt);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM local_installation WHERE id = 1 FOR UPDATE
    `;
    const installation = await tx.localInstallation.findUnique({
      where: { id: 1 },
      select: {
        installationId: true,
      },
    });
    if (
      !installation ||
      installation.installationId !== release.installationId
    ) {
      throw new Error(
        "Configuration release does not match this Local installation."
      );
    }
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM active_configuration WHERE id = 1 FOR UPDATE
    `;
    const active = await tx.activeConfiguration.findUnique({
      where: { id: 1 },
      include: { release: true },
    });
    if (
      active &&
      Number(active.release.version) > Number(release.version)
    ) {
      throw new Error("A newer Local configuration release is active.");
    }
    if (
      active &&
      Number(active.release.version) === Number(release.version)
    ) {
      if (
        active.releaseId !== releaseId ||
        Buffer.from(active.release.payloadSha256).toString("hex") !== hashHex
      ) {
        throw new Error(
          "Configuration release version conflicts with active data."
        );
      }
      return;
    }
    await tx.configurationRelease.upsert({
      where: { releaseId },
      create: {
        releaseId,
        installationId,
        version: BigInt(Number(release.version)),
        schemaVersion: Number(release.schemaVersion),
        payload: configurationJson(configuration),
        payloadSha256: Buffer.from(hashHex, "hex"),
        signature: Buffer.from(releaseSignature, "base64url"),
        publishedAt: new Date(publishedAt),
      },
      update: {},
    });
    await tx.activeConfiguration.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        releaseId,
        activatedAt: new Date(),
      },
      update: { releaseId, activatedAt: new Date() },
    });
  });
  const acknowledgment = await fetch(
    `${cloudApiBase()}/api/sync/configuration/ack`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-local-cloud-secret": getCloudSharedSecret(),
      },
      body: JSON.stringify({
        releaseId: release.releaseId,
        payloadSha256: hashHex,
      }),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!acknowledgment.ok) {
    throw new Error("Cloud configuration acknowledgment failed.");
  }
};
