const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const escpos = require("escpos");
const { resizeReceiptImageByHalf } = require("../dist/local-be/src/services/printer");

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

test("receipt logo is cropped to its artwork and resized by half", async () => {
  const image = await loadImage(
    path.join(__dirname, "../src/assets/logo.png")
  );
  const originalRaster = image.toRaster();
  const resized = resizeReceiptImageByHalf(image);
  const resizedRaster = resized.toRaster();

  assert.ok(resizedRaster.height < Math.floor(originalRaster.height / 2));
  assert.ok(resizedRaster.width < Math.ceil(originalRaster.width / 2));
  assert.ok(
    resizedRaster.data
      .slice(0, resizedRaster.width)
      .some((pixelByte) => pixelByte !== 0)
  );
});
