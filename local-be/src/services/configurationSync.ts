import { createHash, createPublicKey, verify as verifyBytes } from "crypto";
import { canonicalJson } from "../../../shared/utils/canonicalJson";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { getCloudSharedSecret } from "./authService";
import { ConfigurationSyncError } from "./configurationSyncDiagnostics";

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
  if (!configured) {
    throw new ConfigurationSyncError(
      "CLOUD_URL_MISSING",
      "CLOUD_API_URL belum diatur pada konfigurasi komputer ini. Salin alamat Cloud yang benar dari konfigurasi komputer kasir sebelumnya."
    );
  }
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new ConfigurationSyncError(
      "CLOUD_URL_INVALID",
      "CLOUD_API_URL bukan alamat yang valid. Periksa konfigurasi Cloud pada komputer ini."
    );
  }
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new ConfigurationSyncError(
      "CLOUD_URL_INVALID",
      "CLOUD_API_URL harus menggunakan HTTPS (kecuali alamat loopback lokal) dan tidak boleh berisi kredensial atau parameter."
    );
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const getLocalCloudSecret = (): string => {
  try {
    return getCloudSharedSecret();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "AUTH_CONFIGURATION_MISSING"
    ) {
      throw new ConfigurationSyncError(
        "LOCAL_CLOUD_SECRET_MISSING",
        "Secret koneksi Local-Cloud belum terpasang atau tidak valid di komputer ini. Minta administrator menyalin konfigurasi Local yang benar; jangan kirim nilai secret melalui chat."
      );
    }
    throw error;
  }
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
  const apiBase = cloudApiBase();
  const secret = getLocalCloudSecret();
  const response = await fetch(`${apiBase}/api/sync/configuration`, {
    headers: { "x-local-cloud-secret": secret },
    signal: AbortSignal.timeout(10_000),
  });
  const parsedBody: unknown = await response.json().catch(() => null);
  if (!isRecord(parsedBody)) {
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_RESPONSE_INVALID",
      `Cloud mengirim respons yang tidak dapat dibaca (HTTP ${response.status}). Pastikan alamat Cloud benar dan versi Local dan Cloud sesuai.`
    );
  }
  const body = parsedBody as {
    status?: string;
    code?: string;
    data?: { release?: unknown };
  };
  if (!response.ok || body.status !== "success" || !body.data?.release) {
    if (body.status === "success" && body.data?.release === null) return;
    const responseCode =
      typeof body.code === "string" && /^[A-Z0-9_]{1,64}$/.test(body.code)
        ? body.code
        : undefined;
    if (
      response.status === 401 ||
      responseCode === "LOCAL_CLOUD_SECRET_INVALID"
    ) {
      throw new ConfigurationSyncError(
        "LOCAL_CLOUD_SECRET_INVALID",
        "Cloud menolak secret koneksi dari komputer ini. Pastikan konfigurasi Local berasal dari instalasi yang benar dan secret Local cocok dengan Cloud."
      );
    }
    if (response.status === 404) {
      throw new ConfigurationSyncError(
        "CLOUD_ENDPOINT_NOT_FOUND",
        "Endpoint sinkronisasi tidak ditemukan di Cloud. Periksa CLOUD_API_URL dan pastikan versi Local dan Cloud sesuai."
      );
    }
    if (response.status >= 500) {
      throw new ConfigurationSyncError(
        "CLOUD_SERVICE_ERROR",
        `Cloud gagal memproses konfigurasi (HTTP ${response.status}${responseCode ? `, ${responseCode}` : ""}). Pastikan Cloud sehat; coba lagi nanti.`
      );
    }
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_REJECTED",
      `Cloud menolak permintaan konfigurasi (HTTP ${response.status}${responseCode ? `, ${responseCode}` : ""}). Periksa konfigurasi Cloud pada komputer ini.`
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
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_INVALID",
      "Cloud mengirim metadata konfigurasi yang tidak lengkap atau tidak valid. Pastikan versi Local dan Cloud sesuai."
    );
  }
  let configuration: BillingConfiguration;
  try {
    configuration = parseConfiguration(release.configuration);
  } catch {
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_INVALID",
      "Cloud mengirim format konfigurasi yang tidak valid. Pastikan versi Local dan Cloud sesuai."
    );
  }
  const hashHex = createHash("sha256")
    .update(canonicalJson(configuration))
    .digest("hex");
  if (hashHex !== String(release.payloadSha256).toLowerCase()) {
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_DIGEST_INVALID",
      "Pemeriksaan integritas konfigurasi Cloud gagal. Jangan gunakan konfigurasi ini; hubungi administrator."
    );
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
  if (!encodedKey) {
    throw new ConfigurationSyncError(
      "LOCAL_SIGNING_KEY_MISSING",
      "Kunci verifikasi konfigurasi Cloud belum terpasang di komputer ini. Lengkapi konfigurasi Local dari administrator."
    );
  }
  let publicKey;
  try {
    publicKey = createPublicKey(
      Buffer.from(encodedKey, "base64").toString("utf8")
    );
  } catch {
    throw new ConfigurationSyncError(
      "LOCAL_SIGNING_KEY_INVALID",
      "Kunci verifikasi konfigurasi Cloud pada komputer ini tidak valid. Minta administrator memasang konfigurasi Local yang benar."
    );
  }
  const validSignature = verifyBytes(
    "RSA-SHA256",
    Buffer.from(signedMetadata, "utf8"),
    publicKey,
    Buffer.from(String(release.signature), "base64url")
  );
  if (!validSignature) {
    throw new ConfigurationSyncError(
      "CLOUD_CONFIGURATION_SIGNATURE_INVALID",
      "Tanda tangan konfigurasi Cloud tidak valid. Hubungi administrator sebelum melanjutkan."
    );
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
      throw new ConfigurationSyncError(
        "LOCAL_INSTALLATION_MISMATCH",
        "Identitas instalasi pada database Local komputer ini tidak cocok dengan Cloud. Jika aplikasi baru dipindahkan, pulihkan database Local dan file konfigurasi dari komputer lama atau minta administrator menautkan ulang instalasi. Jangan reset database sebelum penjualan antrean dicadangkan."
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
      throw new ConfigurationSyncError(
        "LOCAL_CONFIGURATION_NEWER",
        "Database Local memiliki konfigurasi yang lebih baru daripada Cloud. Periksa apakah database dan alamat Cloud berasal dari instalasi yang sama."
      );
    }
    if (
      active &&
      Number(active.release.version) === Number(release.version)
    ) {
      if (
        active.releaseId !== releaseId ||
        Buffer.from(active.release.payloadSha256).toString("hex") !== hashHex
      ) {
        throw new ConfigurationSyncError(
          "LOCAL_CONFIGURATION_CONFLICT",
          "Versi konfigurasi Cloud bertentangan dengan data aktif di Local. Jangan reset database; minta administrator memeriksa pemindahan instalasi."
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
  }).catch((error: unknown) => {
    if (error instanceof ConfigurationSyncError) throw error;
    throw new ConfigurationSyncError(
      "LOCAL_CONFIGURATION_SAVE_FAILED",
      "Konfigurasi diterima tetapi gagal disimpan ke database Local. Periksa koneksi database dan status migrasi Local."
    );
  });
  const acknowledgment = await fetch(
    `${apiBase}/api/sync/configuration/ack`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-local-cloud-secret": secret,
      },
      body: JSON.stringify({
        releaseId: release.releaseId,
        payloadSha256: hashHex,
      }),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!acknowledgment.ok) {
    throw new ConfigurationSyncError(
      acknowledgment.status === 401
        ? "LOCAL_CLOUD_SECRET_INVALID"
        : "CLOUD_ACKNOWLEDGMENT_FAILED",
      acknowledgment.status === 401
        ? "Cloud menolak secret koneksi saat konfirmasi konfigurasi. Pastikan secret Local cocok dengan Cloud."
        : `Konfigurasi Local sudah tersimpan, tetapi Cloud belum menerima konfirmasi (HTTP ${acknowledgment.status}). Periksa koneksi Cloud; sinkronisasi akan mencoba lagi.`
    );
  }
};
