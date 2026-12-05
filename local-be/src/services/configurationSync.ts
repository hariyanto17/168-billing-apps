import { createHash, createPublicKey, verify as verifyBytes } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { BillingConfiguration, ConfigurationRelease } from "@shared-types/sync";
import type { Prisma } from "../generated/prisma/client";
import { RELAY_COUNT } from "../config/constants";
import { prisma } from "../db/prisma";
import { createSyncNodeAssertion } from "./authService";

type CloudEnvelope<T> = {
  status?: string;
  data?: T;
  code?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const getCloudApiBase = (): string => {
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
    throw new Error(
      "CLOUD_API_URL must be an HTTPS URL or a loopback development URL.",
    );
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const parseConfiguration = (value: unknown): BillingConfiguration => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.pricingTiers) ||
    value.pricingTiers.length > 100 ||
    !Array.isArray(value.promos) ||
    value.promos.length > 100
  ) {
    throw new Error("Configuration payload has an invalid shape.");
  }
  const pricingTiers = value.pricingTiers.map((tier) => {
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
  const promos = value.promos.map((promo) => {
    if (
      !isRecord(promo) ||
      typeof promo.id !== "string" ||
      promo.id.trim().length === 0 ||
      promo.id.length > 120 ||
      typeof promo.name !== "string" ||
      promo.name.trim().length === 0 ||
      promo.name.length > 200 ||
      typeof promo.totalHour !== "number" ||
      !Number.isFinite(promo.totalHour) ||
      promo.totalHour <= 0 ||
      typeof promo.price !== "number" ||
      !Number.isFinite(promo.price) ||
      promo.price < 0 ||
      typeof promo.createdAt !== "string" ||
      !Number.isFinite(Date.parse(promo.createdAt)) ||
      typeof promo.updatedAt !== "string" ||
      !Number.isFinite(Date.parse(promo.updatedAt))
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
    if (!Array.isArray(value.tables) || value.tables.length > RELAY_COUNT) {
      throw new Error("Configuration contains an invalid table list.");
    }
    tables = value.tables.map((table) => {
      if (
        !isRecord(table) ||
        typeof table.id !== "string" ||
        table.id.trim().length === 0 ||
        table.id.length > 120 ||
        typeof table.name !== "string" ||
        table.name.trim().length === 0 ||
        table.name.trim().length > 100 ||
        typeof table.switch !== "number" ||
        !Number.isSafeInteger(table.switch) ||
        table.switch < 1
      ) {
        throw new Error("Configuration contains an invalid table.");
      }
      let pricingTiers: BillingConfiguration["pricingTiers"] | undefined;
      if (table.pricingTiers !== undefined) {
        if (
          !Array.isArray(table.pricingTiers) ||
          table.pricingTiers.length === 0 ||
          table.pricingTiers.length > 100
        ) {
          throw new Error(
            "Configuration contains invalid table pricing tiers.",
          );
        }
        pricingTiers = table.pricingTiers.map((tier) => {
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
            throw new Error(
              "Configuration contains an invalid table pricing tier.",
            );
          }
          return { from: tier.from, to: tier.to, price: tier.price };
        });
      }
      return {
        id: table.id,
        name: table.name,
        switch: table.switch,
        ...(pricingTiers === undefined ? {} : { pricingTiers }),
      };
    });
    if (
      new Set(tables.map((table) => table.id)).size !== tables.length ||
      tables.some((table, index) => table.switch !== index + 1)
    ) {
      throw new Error(
        "Configured table numbers must be unique and run sequentially from 1.",
      );
    }
  }
  return { pricingTiers, promos, ...(tables === undefined ? {} : { tables }) };
};

const configurationJson = (
  configuration: BillingConfiguration,
): Prisma.InputJsonObject => ({
  pricingTiers: configuration.pricingTiers.map((tier) => ({
    from: tier.from,
    to: tier.to,
    price: tier.price,
  })),
  promos: configuration.promos.map((promo) => ({
    id: promo.id,
    name: promo.name,
    totalHour: promo.totalHour,
    price: promo.price,
    createdAt: promo.createdAt,
    updatedAt: promo.updatedAt,
  })),
  ...(configuration.tables === undefined
    ? {}
    : {
        tables: configuration.tables.map((table) => ({
          id: table.id,
          name: table.name,
          switch: table.switch,
          ...(table.pricingTiers === undefined
            ? {}
            : {
                pricingTiers: table.pricingTiers.map((tier) => ({
                  from: tier.from,
                  to: tier.to,
                  price: tier.price,
                })),
              }),
        })),
      }),
});

const verifyRelease = (
  value: unknown,
): ConfigurationRelease<BillingConfiguration> => {
  if (
    !isRecord(value) ||
    typeof value.releaseId !== "string" ||
    !uuidPattern.test(value.releaseId) ||
    typeof value.organizationId !== "string" ||
    !uuidPattern.test(value.organizationId) ||
    typeof value.branchId !== "string" ||
    !uuidPattern.test(value.branchId) ||
    !Number.isSafeInteger(value.version) ||
    Number(value.version) <= 0 ||
    (value.schemaVersion !== 1 && value.schemaVersion !== 2) ||
    typeof value.payloadSha256 !== "string" ||
    !/^[0-9a-f]{64}$/i.test(value.payloadSha256) ||
    typeof value.signature !== "string" ||
    typeof value.publishedAt !== "string" ||
    !Number.isFinite(Date.parse(value.publishedAt))
  ) {
    throw new Error("Cloud configuration release metadata is invalid.");
  }
  const configuration = parseConfiguration(value.configuration);
  if (
    value.schemaVersion === 1 &&
    configuration.tables?.some((table) => table.pricingTiers !== undefined)
  ) {
    throw new Error(
      "Configuration schema version does not support table pricing.",
    );
  }
  const payloadHash = createHash("sha256")
    .update(canonicalJson(configuration))
    .digest("hex");
  if (payloadHash !== value.payloadSha256.toLowerCase()) {
    throw new Error("Cloud configuration payload digest does not match.");
  }
  const signedMetadata = canonicalJson({
    releaseId: value.releaseId,
    organizationId: value.organizationId,
    branchId: value.branchId,
    version: value.version,
    schemaVersion: value.schemaVersion,
    publishedAt: value.publishedAt,
    payloadSha256: value.payloadSha256.toLowerCase(),
  });
  const encodedPublicKey = process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64;
  if (!encodedPublicKey) {
    throw new Error("Cloud configuration verification key is not configured.");
  }
  const publicKey = createPublicKey(
    Buffer.from(encodedPublicKey, "base64").toString("utf8"),
  );
  const validSignature = verifyBytes(
    "RSA-SHA256",
    Buffer.from(signedMetadata, "utf8"),
    publicKey,
    Buffer.from(value.signature, "base64url"),
  );
  if (!validSignature) {
    throw new Error("Cloud configuration release signature is invalid.");
  }
  return {
    releaseId: value.releaseId as ConfigurationRelease["releaseId"],
    organizationId:
      value.organizationId as ConfigurationRelease["organizationId"],
    branchId: value.branchId as ConfigurationRelease["branchId"],
    version: Number(value.version),
    schemaVersion: value.schemaVersion,
    payloadSha256: payloadHash,
    signature: value.signature,
    publishedAt: value.publishedAt,
    configuration,
  };
};

const applyRelease = async (
  release: ConfigurationRelease<BillingConfiguration>,
  syncNodeId: string,
): Promise<void> => {
  await prisma.$transaction(async (client) => {
    // Lock the installation so enrollment and release activation cannot race.
    await client.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM local_installation WHERE id = 1 FOR UPDATE
    `;
    const identity = await client.localInstallation.findUnique({
      where: { id: 1 },
      select: {
        organizationId: true,
        branchId: true,
        syncNodeId: true,
        enrollmentStatus: true,
      },
    });
    if (
      !identity ||
      identity.enrollmentStatus !== "active" ||
      identity.organizationId !== release.organizationId ||
      identity.branchId !== release.branchId ||
      identity.syncNodeId !== syncNodeId
    ) {
      throw new Error(
        "Configuration release does not match the enrolled branch.",
      );
    }

    // Lock the active pointer before comparing versions and replacing it.
    await client.$queryRaw<Array<{ branchId: string }>>`
      SELECT branch_id AS "branchId"
      FROM active_configuration
      WHERE branch_id = ${release.branchId}::uuid
      FOR UPDATE
    `;
    const active = await client.activeConfiguration.findUnique({
      where: { branchId: release.branchId },
      include: { release: true },
    });
    if (active && Number(active.release.version) > release.version) {
      throw new Error("A newer Local configuration release is already active.");
    }
    if (active && Number(active.release.version) === release.version) {
      if (
        active.releaseId !== release.releaseId ||
        Buffer.from(active.release.payloadSha256).toString("hex") !==
          release.payloadSha256
      ) {
        throw new Error(
          "Configuration release version conflicts with the active version.",
        );
      }
      return;
    }
    const prior = await client.configurationRelease.findUnique({
      where: { releaseId: release.releaseId },
      select: {
        branchId: true,
        version: true,
        payloadSha256: true,
        signature: true,
      },
    });
    if (prior) {
      if (
        prior.branchId !== release.branchId ||
        Number(prior.version) !== release.version ||
        Buffer.from(prior.payloadSha256).toString("hex") !==
          release.payloadSha256 ||
        Buffer.from(prior.signature).toString("base64url") !== release.signature
      ) {
        throw new Error(
          "Configuration release ID conflicts with previously received data.",
        );
      }
    } else {
      await client.configurationRelease.create({
        data: {
          releaseId: release.releaseId,
          organizationId: release.organizationId,
          branchId: release.branchId,
          version: BigInt(release.version),
          schemaVersion: release.schemaVersion,
          payload: configurationJson(release.configuration),
          payloadSha256: Buffer.from(release.payloadSha256, "hex"),
          signature: Buffer.from(release.signature, "base64url"),
          publishedAt: new Date(release.publishedAt),
        },
      });
    }
    await client.activeConfiguration.upsert({
      where: { branchId: release.branchId },
      create: {
        branchId: release.branchId,
        releaseId: release.releaseId,
        activatedAt: new Date(),
      },
      update: { releaseId: release.releaseId, activatedAt: new Date() },
    });
  });
};

export const getActiveConfiguration = async () => {
  const installation = await prisma.localInstallation.findUnique({
    where: { id: 1 },
    select: { branchId: true },
  });
  if (!installation?.branchId) return null;
  const active = await prisma.activeConfiguration.findUnique({
    where: { branchId: installation.branchId },
    include: { release: true },
  });
  return active
    ? {
        releaseId: active.release.releaseId,
        version: Number(active.release.version),
        configuration: parseConfiguration(active.release.payload),
        activatedAt: active.activatedAt,
      }
    : null;
};

export const synchronizeConfiguration = async (): Promise<void> => {
  const { token, syncNodeId } = await createSyncNodeAssertion();
  const baseUrl = getCloudApiBase();
  const response = await fetch(`${baseUrl}/api/sync/configuration`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  const body: CloudEnvelope<{ release?: unknown | null }> = await response
    .json()
    .catch(() => ({}));
  if (!response.ok || body.status !== "success" || !body.data) {
    throw new Error(
      `Cloud configuration request failed (${body.code || response.status}).`,
    );
  }
  if (!body.data.release) return;
  const release = verifyRelease(body.data.release);
  await applyRelease(release, syncNodeId);
  const acknowledgment = await fetch(`${baseUrl}/api/sync/configuration/ack`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      releaseId: release.releaseId,
      payloadSha256: release.payloadSha256,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const ackBody: CloudEnvelope<{ acknowledged?: boolean }> =
    await acknowledgment.json().catch(() => ({}));
  if (
    !acknowledgment.ok ||
    ackBody.status !== "success" ||
    ackBody.data?.acknowledged !== true
  ) {
    throw new Error(
      `Cloud configuration acknowledgment failed (${ackBody.code || acknowledgment.status}).`,
    );
  }
};

export {
  applyRelease as applyLocalConfigurationRelease,
  verifyRelease as verifyConfigurationRelease,
};
