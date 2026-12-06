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
import { RELAY_COUNT } from "../config/constants";
import { CloudPrincipal } from "./authService";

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
    if (!Array.isArray(value.tables) || value.tables.length > RELAY_COUNT) {
      throw new ConfigurationError(
        "INVALID_CONFIGURATION",
        `The installation can have at most ${RELAY_COUNT} tables.`,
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
  installationId: string,
  version: number,
  publishedAt: string,
  payloadSha256: string,
  schemaVersion: number
): Buffer => {
  const signedMetadata = canonicalJson({
    releaseId,
    installationId,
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

export const publishConfigurationRelease = async (
  principal: CloudPrincipal,
  input: unknown
) => {
  const submittedConfiguration = validateConfiguration(input);
  const releaseId = randomUUID();
  const publishedAt = new Date();
  return prisma.$transaction(async (client) => {
    await client.cloudInstallation.upsert({
      where: { id: 1 },
      create: {},
      update: {},
    });
    const [installation] = await client.$queryRaw<Array<{ installation_id: string }>>`
      SELECT installation_id FROM cloud_installation WHERE id = 1 FOR UPDATE
    `;
    if (!installation) {
      throw new ConfigurationError(
        "INSTALLATION_UNAVAILABLE",
        "The Local installation record is unavailable.",
        503
      );
    }
    let configuration = submittedConfiguration;
    if (configuration.tables === undefined) {
      const current = await client.configurationState.findUnique({
        where: { id: 1 },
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
    await client.configurationState.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        installationId: installation.installation_id,
        latestVersion: 0n,
      },
      update: {},
    });
    await client.$queryRaw<Array<{ id: number }>>`
      SELECT id
      FROM configuration_state
      WHERE id = 1
      FOR UPDATE
    `;
    const state = await client.configurationState.findUniqueOrThrow({
      where: { id: 1 },
      select: { latestVersion: true },
    });
    const version = Number(state.latestVersion) + 1;
    if (!Number.isSafeInteger(version)) {
      throw new ConfigurationError(
        "CONFIGURATION_VERSION_EXHAUSTED",
        "The installation configuration version is outside the supported range.",
        409
      );
    }
    const signature = signedRelease(
      releaseId,
      installation.installation_id,
      version,
      publishedAt.toISOString(),
      payloadHashHex,
      schemaVersion
    );
    await client.configurationRelease.create({
      data: {
        releaseId,
        installationId: installation.installation_id,
        version: BigInt(version),
        schemaVersion,
        payload: configurationJson(configuration),
        payloadSha256: Uint8Array.from(payloadSha256),
        signature: Uint8Array.from(signature),
        publishedBy: principal.globalUserId,
        publishedAt,
      },
    });
    await client.configurationState.update({
      where: { id: 1 },
      data: {
        latestReleaseId: releaseId,
        latestVersion: BigInt(version),
        updatedAt: new Date(),
      },
    });
    return {
      releaseId,
      installationId: installation.installation_id,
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
  _principal?: CloudPrincipal
) => {
  const state = await prisma.configurationState.findUnique({
    where: { id: 1 },
    include: { release: true },
  });
  const row = state?.release;
  if (!row) {
    return null;
  }
  return {
    releaseId: row.releaseId,
    installationId: row.installationId,
    version: Number(row.version),
    schemaVersion: row.schemaVersion,
    payloadSha256: Buffer.from(row.payloadSha256).toString("hex"),
    signature: Buffer.from(row.signature).toString("base64url"),
    publishedAt: row.publishedAt.toISOString(),
    configuration: parseStoredConfiguration(row.payload),
  };
};

const tableIdNamespace = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");

const createSeededTableId = (installationId: string, tableNumber: number): string => {
  const hash = createHash("sha1")
    .update(tableIdNamespace)
    .update(`${installationId}:${tableNumber}`)
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const createSeededTables = (installationId: string) =>
  Array.from({ length: RELAY_COUNT }, (_, index) => {
    const tableNumber = index + 1;
    return {
      id: createSeededTableId(installationId, tableNumber),
      name: `Meja ${tableNumber}`,
      switch: tableNumber,
    };
  });

export const seedInstallationTables = async (
  principal: CloudPrincipal
) => {
  const installation = await prisma.cloudInstallation.upsert({
    where: { id: 1 },
    create: {},
    update: {},
    select: { installationId: true },
  });
  const current = await getLatestConfigurationRelease();
  const existingTables = new Map(
    current?.configuration.tables?.map((table) => [table.id, table]) ?? []
  );
  const tables = createSeededTables(installation.installationId).map(
    (table) => {
      const existing = existingTables.get(table.id);
      return existing?.pricingTiers === undefined
        ? table
        : { ...table, pricingTiers: existing.pricingTiers };
    }
  );
  const signatureMatchesCurrentFormat =
    current !== null &&
    current.signature ===
      signedRelease(
        current.releaseId,
        current.installationId,
        current.version,
        current.publishedAt,
        current.payloadSha256,
        current.schemaVersion
      ).toString("base64url");
  const alreadySeeded =
    current?.configuration.tables?.length === tables.length &&
    current.configuration.tables.every(
      (table, index) =>
        table.id === tables[index].id &&
        table.name === tables[index].name &&
        table.switch === tables[index].switch
    );
  // Legacy branch-scoped signatures must be replaced with installation-scoped releases.
  if (alreadySeeded && current && signatureMatchesCurrentFormat) {
    return { release: current, changed: false };
  }
  const release = await publishConfigurationRelease(principal, {
    pricingTiers: current?.configuration.pricingTiers ?? [],
    promos: current?.configuration.promos ?? [],
    tables,
  });
  return { release, changed: true };
};

export const getConfigurationForLocalInstallation = async () => {
  const installation = await prisma.cloudInstallation.findUnique({
    where: { id: 1 },
    select: { installationId: true },
  });
  if (!installation) {
    throw new ConfigurationError(
      "INSTALLATION_UNAVAILABLE",
      "The Local installation is unavailable.",
      503
    );
  }
  await prisma.cloudInstallation.update({
    where: { id: 1 },
    data: { status: "active", lastSeenAt: new Date() },
  });
  const state = await prisma.configurationState.findUnique({
    where: { id: 1 },
    include: { release: true },
  });
  const release = state?.release;
  return {
    release: release
      ? {
          releaseId: release.releaseId,
          installationId: installation.installationId,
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
  releaseId: string,
  payloadSha256: string
): Promise<void> => {
  await prisma.$transaction(async (client) => {
    const [release, installation] = await Promise.all([
      client.configurationRelease.findUnique({
        where: { releaseId },
        select: { installationId: true, payloadSha256: true },
      }),
      client.cloudInstallation.findUnique({
        where: { id: 1 },
        select: { installationId: true },
      }),
    ]);
    if (
      !release ||
      !installation ||
      installation.installationId !== release.installationId ||
      Buffer.from(release.payloadSha256).toString("hex") !== payloadSha256
    ) {
      throw new ConfigurationError(
        "CONFIGURATION_RELEASE_MISMATCH",
        "The configuration release does not belong to this installation.",
        409
      );
    }
    const where = {
      installationId_releaseId: {
        installationId: installation.installationId,
        releaseId,
      },
    };
    const current = await client.configurationAck.findUnique({
      where,
      select: { payloadSha256: true },
    });
    if (
      current &&
      !Buffer.from(current.payloadSha256).equals(
        Buffer.from(release.payloadSha256)
      )
    ) {
      throw new ConfigurationError(
        "CONFIGURATION_ACK_CONFLICT",
        "The configuration release acknowledgment conflicts with a prior receipt.",
        409
      );
    }
    await client.configurationAck.upsert({
      where,
      create: {
        installationId: installation.installationId,
        releaseId,
        deviceId: installation.installationId,
        appliedAt: new Date(),
        payloadSha256: release.payloadSha256,
      },
      update: {
        appliedAt: new Date(),
        deviceId: installation.installationId,
      },
    });
  });
};
