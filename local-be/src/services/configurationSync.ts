import { createHash, createPublicKey, verify as verifyBytes } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import { BillingConfiguration, ConfigurationRelease } from "@shared-types/sync";
import { PoolClient } from "pg";
import { pool } from "../db/pool";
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
    throw new Error("CLOUD_API_URL must be an HTTPS URL or a loopback development URL.");
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const parseConfiguration = (value: unknown): BillingConfiguration => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.pricingTiers) ||
    !Array.isArray(value.promos)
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
      typeof promo.name !== "string" ||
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
  return { pricingTiers, promos };
};

const verifyRelease = (value: unknown): ConfigurationRelease<BillingConfiguration> => {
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
    value.schemaVersion !== 1 ||
    typeof value.payloadSha256 !== "string" ||
    !/^[0-9a-f]{64}$/i.test(value.payloadSha256) ||
    typeof value.signature !== "string" ||
    typeof value.publishedAt !== "string" ||
    !Number.isFinite(Date.parse(value.publishedAt))
  ) {
    throw new Error("Cloud configuration release metadata is invalid.");
  }
  const configuration = parseConfiguration(value.configuration);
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
    Buffer.from(encodedPublicKey, "base64").toString("utf8")
  );
  const validSignature = verifyBytes(
    "RSA-SHA256",
    Buffer.from(signedMetadata, "utf8"),
    publicKey,
    Buffer.from(value.signature, "base64url")
  );
  if (!validSignature) {
    throw new Error("Cloud configuration release signature is invalid.");
  }
  return {
    releaseId: value.releaseId as ConfigurationRelease["releaseId"],
    organizationId: value.organizationId as ConfigurationRelease["organizationId"],
    branchId: value.branchId as ConfigurationRelease["branchId"],
    version: Number(value.version),
    schemaVersion: 1,
    payloadSha256: payloadHash,
    signature: value.signature,
    publishedAt: value.publishedAt,
    configuration,
  };
};

const applyRelease = async (
  release: ConfigurationRelease<BillingConfiguration>,
  syncNodeId: string
): Promise<void> => {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    const installation = await client.query<{
      organization_id: string | null;
      branch_id: string | null;
      sync_node_id: string | null;
      enrollment_status: string;
    }>(
      `SELECT organization_id, branch_id, sync_node_id, enrollment_status
       FROM local_installation WHERE id = 1 FOR UPDATE`
    );
    const identity = installation.rows[0];
    if (
      !identity ||
      identity.enrollment_status !== "active" ||
      identity.organization_id !== release.organizationId ||
      identity.branch_id !== release.branchId ||
      identity.sync_node_id !== syncNodeId
    ) {
      throw new Error("Configuration release does not match the enrolled branch.");
    }
    const current = await client.query<{
      release_id: string;
      version: string;
      payload_sha256: Buffer;
    }>(
      `SELECT r.release_id, r.version, r.payload_sha256
       FROM active_configuration a
       JOIN configuration_releases r
         ON r.branch_id = a.branch_id AND r.release_id = a.release_id
       WHERE a.branch_id = $1 FOR UPDATE OF a`,
      [release.branchId]
    );
    const active = current.rows[0];
    if (active && Number(active.version) > release.version) {
      throw new Error("A newer Local configuration release is already active.");
    }
    if (active && Number(active.version) === release.version) {
      if (
        active.release_id !== release.releaseId ||
        active.payload_sha256.toString("hex") !== release.payloadSha256
      ) {
        throw new Error("Configuration release version conflicts with the active version.");
      }
      await client.query("COMMIT");
      return;
    }
    const existing = await client.query<{
      branch_id: string;
      version: string;
      payload_sha256: Buffer;
      signature: Buffer;
    }>(
      `SELECT branch_id, version, payload_sha256, signature
       FROM configuration_releases WHERE release_id = $1 FOR UPDATE`,
      [release.releaseId]
    );
    if (existing.rowCount) {
      const prior = existing.rows[0];
      if (
        prior.branch_id !== release.branchId ||
        Number(prior.version) !== release.version ||
        prior.payload_sha256.toString("hex") !== release.payloadSha256 ||
        prior.signature.toString("base64url") !== release.signature
      ) {
        throw new Error("Configuration release ID conflicts with previously received data.");
      }
    } else {
      await client.query(
        `INSERT INTO configuration_releases (
           release_id, organization_id, branch_id, version, schema_version,
           payload, payload_sha256, signature, published_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          release.releaseId,
          release.organizationId,
          release.branchId,
          release.version,
          release.schemaVersion,
          JSON.stringify(release.configuration),
          Buffer.from(release.payloadSha256, "hex"),
          Buffer.from(release.signature, "base64url"),
          release.publishedAt,
        ]
      );
    }
    await client.query(
      `INSERT INTO active_configuration (branch_id, release_id, activated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (branch_id) DO UPDATE
         SET release_id = EXCLUDED.release_id, activated_at = NOW()`,
      [release.branchId, release.releaseId]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const getActiveConfiguration = async () => {
  const result = await pool.query<{
    release_id: string;
    version: string;
    payload: BillingConfiguration;
    activated_at: Date;
  }>(
    `SELECT r.release_id, r.version, r.payload, a.activated_at
     FROM local_installation i
     JOIN active_configuration a ON a.branch_id = i.branch_id
     JOIN configuration_releases r
       ON r.branch_id = a.branch_id AND r.release_id = a.release_id
     WHERE i.id = 1`
  );
  const row = result.rows[0];
  return row
    ? {
        releaseId: row.release_id,
        version: Number(row.version),
        configuration: row.payload,
        activatedAt: row.activated_at,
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
      `Cloud configuration request failed (${body.code || response.status}).`
    );
  }
  if (!body.data.release) return;
  const release = verifyRelease(body.data.release);
  await applyRelease(release, syncNodeId);
  const acknowledgment = await fetch(
    `${baseUrl}/api/sync/configuration/ack`,
    {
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
    }
  );
  const ackBody: CloudEnvelope<{ acknowledged?: boolean }> =
    await acknowledgment.json().catch(() => ({}));
  if (
    !acknowledgment.ok ||
    ackBody.status !== "success" ||
    ackBody.data?.acknowledged !== true
  ) {
    throw new Error(
      `Cloud configuration acknowledgment failed (${ackBody.code || acknowledgment.status}).`
    );
  }
};

export {
  applyRelease as applyLocalConfigurationRelease,
  verifyRelease as verifyConfigurationRelease,
};
