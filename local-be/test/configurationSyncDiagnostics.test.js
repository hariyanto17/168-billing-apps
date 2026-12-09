const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  ConfigurationSyncError,
  getConfigurationSyncDiagnostic,
} = require("../dist/local-be/src/services/configurationSyncDiagnostics");

test("configuration sync diagnostics explain an installation mismatch safely", () => {
  const diagnostic = getConfigurationSyncDiagnostic(
    new ConfigurationSyncError(
      "LOCAL_INSTALLATION_MISMATCH",
      "Identitas instalasi pada database Local komputer ini tidak cocok dengan Cloud. Jika aplikasi baru dipindahkan, pulihkan database Local dan file konfigurasi dari komputer lama atau minta administrator menautkan ulang instalasi. Jangan reset database sebelum penjualan antrean dicadangkan."
    )
  );

  assert.equal(diagnostic.code, "LOCAL_INSTALLATION_MISMATCH");
  assert.match(diagnostic.message, /komputer lama/);
  assert.match(diagnostic.message, /Jangan reset database/);
});

test("configuration sync diagnostics classify common connection failures", () => {
  const diagnostic = getConfigurationSyncDiagnostic({
    cause: { code: "ENOTFOUND" },
  });

  assert.equal(diagnostic.code, "CLOUD_ENOTFOUND");
  assert.match(diagnostic.message, /Nama host Cloud tidak ditemukan/);
  assert.equal(diagnostic.detailCode, "ENOTFOUND");
});

test("unexpected configuration errors do not expose raw error contents", () => {
  const diagnostic = getConfigurationSyncDiagnostic(
    new Error("secret=do-not-log")
  );

  assert.equal(diagnostic.code, "CONFIGURATION_SYNC_FAILED");
  assert.doesNotMatch(diagnostic.message, /do-not-log/);
});
