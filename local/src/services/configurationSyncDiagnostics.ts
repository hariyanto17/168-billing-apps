type DiagnosticError = {
  code: string;
  message: string;
  detailCode?: string;
};

const networkErrorMessages: Record<string, string> = {
  ENOTFOUND: "Nama host Cloud tidak ditemukan. Periksa koneksi internet dan CLOUD_API_URL di konfigurasi komputer ini.",
  EAI_AGAIN: "DNS Cloud sedang tidak dapat diakses. Periksa koneksi internet dan coba lagi.",
  ECONNREFUSED: "Koneksi ke Cloud ditolak. Pastikan layanan Cloud aktif dan CLOUD_API_URL benar.",
  ECONNRESET: "Koneksi ke Cloud terputus. Periksa jaringan komputer ini dan coba lagi.",
  ETIMEDOUT: "Cloud tidak merespons tepat waktu. Periksa jaringan komputer ini dan status layanan Cloud.",
  UND_ERR_CONNECT_TIMEOUT: "Cloud tidak merespons tepat waktu. Periksa jaringan komputer ini dan status layanan Cloud.",
  CERT_HAS_EXPIRED: "Sertifikat HTTPS Cloud kedaluwarsa. Minta administrator memperbarui sertifikat Cloud.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "Sertifikat HTTPS Cloud tidak dapat diverifikasi. Periksa tanggal komputer dan sertifikat Cloud.",
  ERR_TLS_CERT_ALTNAME_INVALID: "Nama pada sertifikat HTTPS Cloud tidak cocok dengan alamat Cloud. Periksa CLOUD_API_URL.",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getSafeCode = (value: unknown): string | undefined =>
  typeof value === "string" && /^[A-Z0-9_]{1,64}$/.test(value)
    ? value
    : undefined;

export class ConfigurationSyncError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ConfigurationSyncError";
    this.code = code;
  }
}

export const getConfigurationSyncDiagnostic = (
  error: unknown
): DiagnosticError => {
  if (error instanceof ConfigurationSyncError) {
    return { code: error.code, message: error.message };
  }

  if (isRecord(error)) {
    const cause = isRecord(error.cause) ? error.cause : undefined;
    const networkCode = getSafeCode(cause?.code);
    if (networkCode && networkErrorMessages[networkCode]) {
      return {
        code: `CLOUD_${networkCode}`,
        message: networkErrorMessages[networkCode],
        detailCode: networkCode,
      };
    }

    const errorCode = getSafeCode(error.code);
    if (errorCode === "AUTH_CONFIGURATION_MISSING") {
      return {
        code: "LOCAL_CLOUD_SECRET_MISSING",
        message: "Secret koneksi Local-Cloud belum terpasang atau tidak valid di komputer ini. Minta administrator menyalin konfigurasi Local yang benar; jangan kirim nilai secret melalui chat.",
      };
    }
    if (errorCode === "LOCAL_CLOUD_SECRET_INVALID") {
      return {
        code: errorCode,
        message: "Cloud menolak secret koneksi dari komputer ini. Pastikan konfigurasi Local berasal dari instalasi yang benar dan secret Local cocok dengan Cloud.",
      };
    }
    if (errorCode === "CONFIGURATION_RELEASE_MISMATCH") {
      return {
        code: "LOCAL_INSTALLATION_MISMATCH",
        message: "Identitas instalasi pada database Local komputer ini tidak cocok dengan Cloud. Jika aplikasi baru dipindahkan, pulihkan database Local dan file konfigurasi dari komputer lama atau minta administrator menautkan ulang instalasi. Jangan reset database sebelum penjualan antrean dicadangkan.",
      };
    }
    if (errorCode && /^P\d{4}$/.test(errorCode)) {
      return {
        code: "LOCAL_DATABASE_ERROR",
        message: "Konfigurasi Cloud diterima, tetapi database Local gagal menyimpannya. Periksa koneksi database dan status migrasi Local.",
        detailCode: errorCode,
      };
    }
  }

  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return {
      code: "CLOUD_TIMEOUT",
      message: "Cloud tidak merespons dalam batas waktu. Periksa koneksi komputer ini dan status layanan Cloud.",
    };
  }

  return {
    code: "CONFIGURATION_SYNC_FAILED",
    message: "Sinkronisasi konfigurasi gagal karena kesalahan yang belum dikenali. Periksa log Local BE untuk detail aman dan pastikan konfigurasi komputer ini sesuai dengan komputer kasir yang dipindahkan.",
  };
};
