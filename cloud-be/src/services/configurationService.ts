import {
  createHash,
  createPrivateKey,
  randomUUID,
  sign as signBytes,
} from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { PoolClient } from "pg";
import { pool } from "../db/pool";
import { AuthError, CloudPrincipal } from "./authService";

interface ConfigurationPayload {
  pricingTiers: Array<{ from: string; to: string; price: number }>;
  promos: Array<{
    id: string;
    name: string;
    totalHour: number;
    price: number;
    createdAt: string;
    updatedAt: string;
  }>;
}

interface SyncNodeIdentity {
  branch_id: string;
  organization_id: string;
  node_status: string;
  device_status: string;
}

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
      throw new ConfigurationError(
        "INVALID_CONFIGURATION",
        "A pricing tier is invalid.",
        400
      );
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
  return { pricingTiers, promos };
};

const signedRelease = (
  releaseId: string,
  organizationId: string,
  branchId: string,
  version: number,
  publishedAt: string,
  payloadSha256: string
): Buffer => {
  const signedMetadata = canonicalJson({
    releaseId,
    organizationId,
    branchId,
    version,
    schemaVersion: 1,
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
  const configuration = validateConfiguration(input);
  const payloadJson = canonicalJson(configuration);
  const payloadSha256 = createHash("sha256")
    .update(payloadJson)
    .digest();
  const payloadHashHex = payloadSha256.toString("hex");
  const releaseId = randomUUID();
  const publishedAt = new Date().toISOString();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const branch = await client.query(
      `SELECT id FROM branches
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [branchId, organizationId]
    );
    if (!branch.rowCount) {
      throw new ConfigurationError(
        "BRANCH_NOT_FOUND",
        "The requested branch is not in this organization.",
        404
      );
    }
    await client.query(
      `INSERT INTO branch_configuration_state (branch_id, latest_version)
       VALUES ($1, 0) ON CONFLICT (branch_id) DO NOTHING`,
      [branchId]
    );
    const state = await client.query<{ latest_version: string }>(
      `SELECT latest_version FROM branch_configuration_state
       WHERE branch_id = $1 FOR UPDATE`,
      [branchId]
    );
    const version = Number(state.rows[0].latest_version) + 1;
    const signature = signedRelease(
      releaseId,
      organizationId,
      branchId,
      version,
      publishedAt,
      payloadHashHex
    );
    await client.query(
      `INSERT INTO configuration_releases (
         release_id, organization_id, branch_id, version, schema_version,
         payload, payload_sha256, signature, published_by, published_at
       ) VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $9)`,
      [
        releaseId,
        organizationId,
        branchId,
        version,
        payloadJson,
        payloadSha256,
        signature,
        principal.globalUserId,
        publishedAt,
      ]
    );
    await client.query(
      `UPDATE branch_configuration_state
       SET latest_release_id = $2, latest_version = $3, updated_at = NOW()
       WHERE branch_id = $1`,
      [branchId, releaseId, version]
    );
    await client.query("COMMIT");
    return {
      releaseId,
      organizationId,
      branchId,
      version,
      schemaVersion: 1,
      payloadSha256: payloadHashHex,
      signature: signature.toString("base64url"),
      publishedAt,
      configuration,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const getLatestConfigurationRelease = async (
  principal: CloudPrincipal,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  const result = await pool.query<{
    release_id: string;
    branch_id: string;
    version: string;
    schema_version: number;
    payload: ConfigurationPayload;
    payload_sha256: Buffer;
    signature: Buffer;
    published_at: Date;
  }>(
    `SELECT r.release_id, r.branch_id, r.version, r.schema_version,
            r.payload, r.payload_sha256, r.signature, r.published_at
     FROM branch_configuration_state s
     JOIN configuration_releases r
       ON r.branch_id = s.branch_id AND r.release_id = s.latest_release_id
     WHERE s.branch_id = $1 AND r.organization_id = $2`,
    [branchId, organizationId]
  );
  const row = result.rows[0];
  if (!row) {
    const branch = await pool.query(
      "SELECT 1 FROM branches WHERE id = $1 AND organization_id = $2",
      [branchId, organizationId]
    );
    if (!branch.rowCount) {
      throw new ConfigurationError(
        "BRANCH_NOT_FOUND",
        "The requested branch is not in this organization.",
        404
      );
    }
    return null;
  }
  return {
    releaseId: row.release_id,
    organizationId,
    branchId: row.branch_id,
    version: Number(row.version),
    schemaVersion: row.schema_version,
    payloadSha256: row.payload_sha256.toString("hex"),
    signature: row.signature.toString("base64url"),
    publishedAt: row.published_at.toISOString(),
    configuration: row.payload,
  };
};

export const getConfigurationForSyncNode = async (syncNodeId: string) => {
  const node = await pool.query<SyncNodeIdentity>(
    `SELECT n.branch_id, b.organization_id,
            n.status AS node_status, d.status AS device_status
     FROM sync_nodes n
     JOIN branches b ON b.id = n.branch_id
     JOIN cashier_devices d
       ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
     WHERE n.id = $1`,
    [syncNodeId]
  );
  const identity = node.rows[0];
  if (!identity) {
    throw new ConfigurationError(
      "SYNC_NODE_UNAUTHORIZED",
      "The Local device is not registered.",
      401
    );
  }
  if (identity.node_status !== "active" || identity.device_status !== "active") {
    throw new ConfigurationError(
      "SYNC_NODE_REVOKED",
      "The Local device is not authorized to synchronize configuration.",
      403
    );
  }
  const result = await pool.query<{
    release_id: string;
    version: string;
    schema_version: number;
    payload: ConfigurationPayload;
    payload_sha256: Buffer;
    signature: Buffer;
    published_at: Date;
  }>(
    `SELECT r.release_id, r.version, r.schema_version, r.payload,
            r.payload_sha256, r.signature, r.published_at
     FROM branch_configuration_state s
     JOIN configuration_releases r
       ON r.branch_id = s.branch_id AND r.release_id = s.latest_release_id
     WHERE s.branch_id = $1`,
    [identity.branch_id]
  );
  const release = result.rows[0];
  return {
    release: release
      ? {
          releaseId: release.release_id,
          organizationId: identity.organization_id,
          branchId: identity.branch_id,
          version: Number(release.version),
          schemaVersion: release.schema_version,
          payloadSha256: release.payload_sha256.toString("hex"),
          signature: release.signature.toString("base64url"),
          publishedAt: release.published_at.toISOString(),
          configuration: release.payload,
        }
      : null,
  };
};

export const acknowledgeConfigurationRelease = async (
  syncNodeId: string,
  releaseId: string,
  payloadSha256: string
): Promise<void> => {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    const release = await client.query<{
      branch_id: string;
      payload_sha256: Buffer;
      node_branch_id: string;
      node_status: string;
      device_status: string;
    }>(
      `SELECT r.branch_id, r.payload_sha256, n.branch_id AS node_branch_id,
              n.status AS node_status, d.status AS device_status
       FROM configuration_releases r
       JOIN sync_nodes n ON n.id = $2
       JOIN cashier_devices d
         ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
       WHERE r.release_id = $1`,
      [releaseId, syncNodeId]
    );
    const row = release.rows[0];
    if (
      !row ||
      row.branch_id !== row.node_branch_id ||
      row.payload_sha256.toString("hex") !== payloadSha256
    ) {
      throw new ConfigurationError(
        "CONFIGURATION_RELEASE_MISMATCH",
        "The configuration release does not belong to this device.",
        409
      );
    }
    if (row.node_status !== "active" || row.device_status !== "active") {
      throw new ConfigurationError(
        "SYNC_NODE_REVOKED",
        "The Local device is not authorized to acknowledge configuration.",
        403
      );
    }
    await client.query(
      `INSERT INTO branch_configuration_acks (
         branch_id, sync_node_id, release_id, applied_at, payload_sha256
       ) VALUES ($1, $2, $3, NOW(), $4)
       ON CONFLICT (sync_node_id, release_id) DO UPDATE
         SET applied_at = EXCLUDED.applied_at
         WHERE branch_configuration_acks.payload_sha256 = EXCLUDED.payload_sha256`,
      [row.branch_id, syncNodeId, releaseId, row.payload_sha256]
    );
    const acknowledgment = await client.query(
      `SELECT 1 FROM branch_configuration_acks
       WHERE sync_node_id = $1 AND release_id = $2
         AND payload_sha256 = $3`,
      [syncNodeId, releaseId, row.payload_sha256]
    );
    if (!acknowledgment.rowCount) {
      throw new ConfigurationError(
        "CONFIGURATION_ACK_CONFLICT",
        "The configuration release acknowledgment conflicts with a prior receipt.",
        409
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
