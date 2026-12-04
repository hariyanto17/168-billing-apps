const assert = require("node:assert/strict");
const { test } = require("node:test");

const { hashPassword, verifyPassword } = require("../dist/local-be/src/services/authService");

test("Local passwords use verifiable Argon2id hashes and reject legacy hash formats", async () => {
  const password = "test-only-password-123";
  const verifier = await hashPassword(password);

  assert.match(verifier, /^\$argon2id\$/);
  assert.equal(await verifyPassword(password, verifier), true);
  assert.equal(await verifyPassword("incorrect-password", verifier), false);
  assert.equal(await verifyPassword(password, "$2b$12$not-a-valid-argon-hash"), false);
});
