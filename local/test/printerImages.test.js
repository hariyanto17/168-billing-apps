const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const escpos = require("escpos");
const { resizeReceiptLogo } = require("../dist/local/src/services/printer");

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

test("receipt logo is cropped and printed at 40 percent scale", async () => {
  const image = await loadImage(
    path.join(__dirname, "../src/assets/logo.png")
  );
  const resized = resizeReceiptLogo(image);
  const raster = image.toRaster();
  let left = image.size.width;
  let top = image.size.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < image.size.height; y += 1) {
    for (let byteX = 0; byteX < raster.width; byteX += 1) {
      const sourceByte = raster.data[y * raster.width + byteX];
      for (let bit = 0; bit < 8; bit += 1) {
        if ((sourceByte & (0x80 >> bit)) !== 0) {
          const x = byteX * 8 + bit;
          if (x >= image.size.width) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
  }

  assert.equal(resized.size.width, Math.floor((right - left + 1) * 0.4));
  assert.equal(resized.size.height, Math.floor((bottom - top + 1) * 0.4));
});
