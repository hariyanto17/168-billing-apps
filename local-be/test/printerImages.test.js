const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const escpos = require("escpos");

const loadImage = (imagePath) =>
  new Promise((resolve, reject) => {
    escpos.Image.load(imagePath, (image) => {
      if (image instanceof Error) {
        reject(image);
        return;
      }
      resolve(image);
    });
  });

test("receipt and QR images load and rasterize through escpos", async () => {
  for (const filename of ["logo.png", "qris-cafe.png"]) {
    const image = await loadImage(
      path.join(__dirname, "../src/assets", filename)
    );
    assert.ok(image.size.width > 0);
    assert.ok(image.size.height > 0);
    assert.ok(image.toBitmap().data.length > 0);
    assert.ok(image.toRaster().data.length > 0);
  }
});
