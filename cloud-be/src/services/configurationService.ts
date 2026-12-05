import {
  createHash,
  createPrivateKey,
  randomUUID,
  sign as signBytes,
} from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import type { BillingTable } from "../../../shared/types/sync";
import type { PricingTier } from "../../../shared/types/pricingTier";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { MAX_TABLE_COUNT } from "../config/constants";
import { AuthError, CloudPrincipal } from "./authService";

interface ConfigurationPayload {
  pricingTiers: PricingTier[];
  promos: Array<{
    id: string;
    name: string;
    totalHour: number;
    price: number;
    createdAt: string;
    updatedAt: string;
  }>;
  tables?: BillingTable[];
}

const CURRENT_CONFIGURATION_SCHEMA_VERSION = 2;

export class ConfigurationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const parsePricingTiers = (
  value: unknown,
  createError: (message: string) => Error,
  requireAtLeastOne = false
): PricingTier[] => {
  if (
    !Array.isArray(value) ||
    value.length > 100 ||
    (requireAtLeastOne && value.length === 0)
  ) {
    throw createError("Pricing tiers must contain between 1 and 100 entries.");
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
      throw createError("A pricing tier is invalid.");
    }
    return { from: tier.from, to: tier.to, price: tier.price };
  });
};

const getSigningKey = () => {
  const encoded = process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64;
  if (!encoded) {
    throw new ConfigurationError(
      "AUTH_CONFIGURATION_MISSING",
      "Configuration signing is unavailable.",
      503
    );
  }
  try {
    const key = createPrivateKey(Buffer.from(encoded, "base64").toString("utf8"));
    if (
      key.asymmetricKeyType !== "rsa" ||
      Number(key.asymmetricKeyDetails?.modulusLength) < 2048
    ) {
      throw new Error("Unsupported key type.");
    }
    return key;
  } catch {
    throw new ConfigurationError(
      "AUTH_CONFIGURATION_INVALID",
      "Configuration signing is unavailable.",
      503
    );
  }
};

const validateConfiguration = (value: unknown): ConfigurationPayload => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.pricingTiers) ||
    !Array.isArray(value.promos) ||
    value.pricingTiers.length > 100 ||
    value.promos.length > 100
  ) {
    throw new ConfigurationError(
      "INVALID_CONFIGURATION",
      "Configuration must include valid pricing tiers and promotions.",
      400
    );
  }
  const invalidConfiguration = (message: string) =>
    new ConfigurationError("INVALID_CONFIGURATION", message, 400);
  const pricingTiers = parsePricingTiers(
    value.pricingTiers,
    invalidConfiguration
  );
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
      promo.price < 0
    ) {
      throw new ConfigurationError(
        "INVALID_CONFIGURATION",
        "A promotion is invalid.",
        400
      );
    }
    const now = new Date().toISOString();
    return {
      id: promo.id,
      name: promo.name.trim(),
      totalHour: promo.totalHour,
      price: promo.price,
      createdAt:
        typeof promo.createdAt === "string" &&
        Number.isFinite(Date.parse(promo.createdAt))
          ? promo.createdAt
          : now,
      updatedAt: now,
    };
  });
  let tables: ConfigurationPayload["tables"];
  if (value.tables !== undefined) {
    if (!Array.isArray(value.tables) || value.tables.length > MAX_TABLE_COUNT) {
      throw new ConfigurationError(
        "INVALID_CONFIGURATION",
        `A branch can have at most ${MAX_TABLE_COUNT} tables.`,
        400
      );
    }
    tables = value.tables
      .map((table) => {
        if (
          !isRecord(table) ||
          typeof table.id !== "string" ||
          table.id.trim().length === 0 ||
          table.id.length > 120 ||
          typeof table.name !== "string" ||
          table.name.trim().length === 0 ||
          table.name.trim().length > 100 ||
          !Number.isSafeInteger(table.switch) ||
          Number(table.switch) < 1
        ) {
          throw new ConfigurationError(
            "INVALID_CONFIGURATION",
            "A table must have a valid ID, name, and positive number.",
            400
          );
        }
        let tablePricingTiers: PricingTier[] | undefined;
        if (table.pricingTiers !== undefined) {
          tablePricingTiers = parsePricingTiers(
            table.pricingTiers,
            invalidConfiguration,
            true
          );
        }
        return {
          id: table.id.trim(),
          name: table.name.trim(),
          switch: Number(table.switch),
          ...(tablePricingTiers === undefined
            ? {}
            : { pricingTiers: tablePricingTiers }),
        };
      })
      .sort((a, b) => a.switch - b.switch);
    if (
      new Set(tables.map((table) => table.id)).size !== tables.length ||
      tables.some((table, index) => table.switch !== index + 1)
    ) {
      throw new ConfigurationError(
        "INVALID_CONFIGURATION",
        "Table numbers must be unique and run sequentially from 1.",
        400
      );
    }
  }
  return { pricingTiers, promos, ...(tables === undefined ? {} : { tables }) };
};

const configurationJson = (
  configuration: ConfigurationPayload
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

const parseStoredConfiguration = (
  value: Prisma.JsonValue
): ConfigurationPayload => {
  if (!isRecord(value) || !Array.isArray(value.pricingTiers) || !Array.isArray(value.promos)) {
    throw new Error("Stored configuration payload is invalid.");
  }
  const pricingTiers = value.pricingTiers.map((tier) => {
    if (
      !isRecord(tier) ||
      typeof tier.from !== "string" ||
      typeof tier.to !== "string" ||
      typeof tier.price !== "number"
    ) {
      throw new Error("Stored configuration contains an invalid pricing tier.");
    }
    return { from: tier.from, to: tier.to, price: tier.price };
  });
  const promos = value.promos.map((promo) => {
    if (
      !isRecord(promo) ||
      typeof promo.id !== "string" ||
      typeof promo.name !== "string" ||
      typeof promo.totalHour !== "number" ||
      typeof promo.price !== "number" ||
      typeof promo.createdAt !== "string" ||
      typeof promo.updatedAt !== "string"
    ) {
      throw new Error("Stored configuration contains an invalid promotion.");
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
  let tables: ConfigurationPayload["tables"];
  if (value.tables !== undefined) {
    if (!Array.isArray(value.tables)) {
      throw new Error("Stored configuration contains an invalid table list.");
    }
    tables = value.tables.map((table) => {
      if (
        !isRecord(table) ||
        typeof table.id !== "string" ||
        typeof table.name !== "string" ||
        typeof table.switch !== "number"
      ) {
        throw new Error("Stored configuration contains an invalid table.");
      }
      let pricingTiers: PricingTier[] | undefined;
      if (table.pricingTiers !== undefined) {
        pricingTiers = parsePricingTiers(
          table.pricingTiers,
          (message) => new Error(message),
          true
        );
      }
      return {
        id: table.id,
        name: table.name,
        switch: table.switch,
        ...(pricingTiers === undefined ? {} : { pricingTiers }),
      };
    });
  }
  return { pricingTiers, promos, ...(tables === undefined ? {} : { tables }) };
};

const signedRelease = (
  releaseId: string,
  organizationId: string,
  branchId: string,
  version: number,
  publishedAt: string,
  payloadSha256: string,
  schemaVersion: number
): Buffer => {
  const signedMetadata = canonicalJson({
    releaseId,
    organizationId,
    branchId,
    version,
    schemaVersion,
    publishedAt,
    payloadSha256,
  });
  return signBytes(
    "RSA-SHA256",
    Buffer.from(signedMetadata, "utf8"),
    getSigningKey()
  );
};

const requireOrganization = (principal: CloudPrincipal): string => {
  if (!principal.organizationId) {
    throw new AuthError(
      "ORGANIZATION_NOT_MAPPED",
      "This administrator has not been assigned to an organization.",
      403
    );
  }
  return principal.organizationId;
};

export const publishConfigurationRelease = async (
  principal: CloudPrincipal,
  branchId: string,
  input: unknown
) => {
  const organizationId = requireOrganization(principal);
  const submittedConfiguration = validateConfiguration(input);
  const releaseId = randomUUID();
  const publishedAt = new Date();
  return prisma.$transaction(async (client) => {
    // Branch-level locking serializes version allocation for a branch.
    const branch = await client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM branches
      WHERE id = ${branchId}::uuid
        AND organization_id = ${organizationId}::uuid
      FOR UPDATE
    `;
    if (!branch.length) {
      throw new ConfigurationError(
        "BRANCH_NOT_FOUND",
        "The requested branch is not in this organization.",
        404
      );
    }
    let configuration = submittedConfiguration;
    if (configuration.tables === undefined) {
      const current = await client.branchConfigurationState.findUnique({
        where: { branchId },
        include: { release: true },
      });
      if (current?.release) {
        const currentTables = parseStoredConfiguration(
          current.release.payload
        ).tables;
        if (currentTables !== undefined) {
          configuration = { ...configuration, tables: currentTables };
        }
      }
    }
    const payloadSha256 = createHash("sha256")
      .update(canonicalJson(configuration))
      .digest();
    const payloadHashHex = payloadSha256.toString("hex");
    const schemaVersion = configuration.tables?.some(
      (table) => table.pricingTiers !== undefined
    )
      ? CURRENT_CONFIGURATION_SCHEMA_VERSION
      : 1;
    await client.branchConfigurationState.upsert({
      where: { branchId },
      create: { branchId, latestVersion: 0n },
      update: {},
    });
    // Lock the version row while reading and updating its current release.
    await client.$queryRaw<Array<{ branchId: string }>>`
      SELECT branch_id AS "branchId"
      FROM branch_configuration_state
      WHERE branch_id = ${branchId}::uuid
      FOR UPDATE
    `;
    const state = await client.branchConfigurationState.findUniqueOrThrow({
      where: { branchId },
      select: { latestVersion: true },
    });
    const version = Number(state.latestVersion) + 1;
    if (!Number.isSafeInteger(version)) {
      throw new ConfigurationError(
        "CONFIGURATION_VERSION_EXHAUSTED",
        "The branch configuration version is outside the supported range.",
        409
      );
    }
    const signature = signedRelease(
      releaseId,
      organizationId,
      branchId,
      version,
      publishedAt.toISOString(),
      payloadHashHex,
      schemaVersion
    );
    await client.configurationRelease.create({
      data: {
        releaseId,
        organizationId,
        branchId,
        version: BigInt(version),
        schemaVersion,
        payload: configurationJson(configuration),
        payloadSha256: Uint8Array.from(payloadSha256),
        signature: Uint8Array.from(signature),
        publishedBy: principal.globalUserId,
        publishedAt,
      },
    });
    await client.branchConfigurationState.update({
      where: { branchId },
      data: {
        latestReleaseId: releaseId,
        latestVersion: BigInt(version),
        updatedAt: new Date(),
      },
    });
    return {
      releaseId,
      organizationId,
      branchId,
      version,
      schemaVersion,
      payloadSha256: payloadHashHex,
      signature: signature.toString("base64url"),
      publishedAt: publishedAt.toISOString(),
      configuration,
    };
  });
};

export const getLatestConfigurationRelease = async (
  principal: CloudPrincipal,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true },
  });
  if (!branch) {
    throw new ConfigurationError(
      "BRANCH_NOT_FOUND",
      "The requested branch is not in this organization.",
      404
    );
  }
  const state = await prisma.branchConfigurationState.findUnique({
    where: { branchId },
    include: { release: true },
  });
  const row = state?.release;
  if (!row) {
    return null;
  }
  return {
    releaseId: row.releaseId,
    organizationId,
    branchId: row.branchId,
    version: Number(row.version),
    schemaVersion: row.schemaVersion,
    payloadSha256: Buffer.from(row.payloadSha256).toString("hex"),
    signature: Buffer.from(row.signature).toString("base64url"),
    publishedAt: row.publishedAt.toISOString(),
    configuration: parseStoredConfiguration(row.payload),
  };
};

const tableIdNamespace = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");

const createSeededTableId = (branchId: string, tableNumber: number): string => {
  const hash = createHash("sha1")
    .update(tableIdNamespace)
    .update(`${branchId}:${tableNumber}`)
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const createSeededTables = (branchId: string) =>
  Array.from({ length: MAX_TABLE_COUNT }, (_, index) => {
    const tableNumber = index + 1;
    return {
      id: createSeededTableId(branchId, tableNumber),
      name: `Meja ${tableNumber}`,
      switch: tableNumber,
    };
  });

export const seedBranchTables = async (
  principal: CloudPrincipal,
  branchId: string
) => {
  const current = await getLatestConfigurationRelease(principal, branchId);
  const tables = createSeededTables(branchId);
  const alreadySeeded =
    current?.configuration.tables?.length === tables.length &&
    current.configuration.tables.every(
      (table, index) =>
        table.id === tables[index].id &&
        table.name === tables[index].name &&
        table.switch === tables[index].switch
    );
  if (alreadySeeded && current) {
    return { release: current, changed: false };
  }
  const release = await publishConfigurationRelease(principal, branchId, {
    pricingTiers: current?.configuration.pricingTiers ?? [],
    promos: current?.configuration.promos ?? [],
    tables,
  });
  return { release, changed: true };
};

export const getConfigurationForSyncNode = async (syncNodeId: string) => {
  const node = await prisma.syncNode.findUnique({
    where: { id: syncNodeId },
    include: { branch: true, cashierDevice: true },
  });
  if (!node || !node.cashierDevice) {
    throw new ConfigurationError(
      "SYNC_NODE_UNAUTHORIZED",
      "The Local device is not registered.",
      401
    );
  }
  if (node.status !== "active" || node.cashierDevice.status !== "active") {
    throw new ConfigurationError(
      "SYNC_NODE_REVOKED",
      "The Local device is not authorized to synchronize configuration.",
      403
    );
  }
  const state = await prisma.branchConfigurationState.findUnique({
    where: { branchId: node.branchId },
    include: { release: true },
  });
  const release = state?.release;
  return {
    release: release
      ? {
          releaseId: release.releaseId,
          organizationId: node.branch.organizationId,
          branchId: node.branchId,
          version: Number(release.version),
          schemaVersion: release.schemaVersion,
          payloadSha256: Buffer.from(release.payloadSha256).toString("hex"),
          signature: Buffer.from(release.signature).toString("base64url"),
          publishedAt: release.publishedAt.toISOString(),
          configuration: parseStoredConfiguration(release.payload),
        }
      : null,
  };
};

export const acknowledgeConfigurationRelease = async (
  syncNodeId: string,
  releaseId: string,
  payloadSha256: string
): Promise<void> => {
  await prisma.$transaction(async (client) => {
    const [release, node] = await Promise.all([
      client.configurationRelease.findUnique({
        where: { releaseId },
        select: { branchId: true, payloadSha256: true },
      }),
      client.syncNode.findUnique({
        where: { id: syncNodeId },
        include: { cashierDevice: true },
      }),
    ]);
    if (
      !release ||
      !node?.cashierDevice ||
      release.branchId !== node.branchId ||
      Buffer.from(release.payloadSha256).toString("hex") !== payloadSha256
    ) {
      throw new ConfigurationError(
        "CONFIGURATION_RELEASE_MISMATCH",
        "The configuration release does not belong to this device.",
        409
      );
    }
    if (node.status !== "active" || node.cashierDevice.status !== "active") {
      throw new ConfigurationError(
        "SYNC_NODE_REVOKED",
        "The Local device is not authorized to acknowledge configuration.",
        403
      );
    }
    await client.branchConfigurationAck.upsert({
      where: { syncNodeId_releaseId: { syncNodeId, releaseId } },
      create: {
        branchId: release.branchId,
        syncNodeId,
        releaseId,
        appliedAt: new Date(),
        payloadSha256: release.payloadSha256,
      },
      update: { appliedAt: new Date() },
    });
    const acknowledgment = await client.branchConfigurationAck.findUnique({
      where: { syncNodeId_releaseId: { syncNodeId, releaseId } },
      select: { payloadSha256: true },
    });
    if (
      !acknowledgment ||
      !Buffer.from(acknowledgment.payloadSha256).equals(
        Buffer.from(release.payloadSha256)
      )
    ) {
      throw new ConfigurationError(
        "CONFIGURATION_ACK_CONFLICT",
        "The configuration release acknowledgment conflicts with a prior receipt.",
        409
      );
    }
  });
};
