/// <reference path="../escpos-usb.d.ts" />

import escpos from "escpos";
import USB from "escpos-usb";
import path from "path";
import { PrinterData } from "../utils/interface";
import { isPrinterDisabled } from "../config/hardwareMode";
import { windowsPrinterName, WindowsPrinterQueue } from "./windowsPrinterQueue";

escpos.USB = USB;

let device: any = null;
let printer: escpos.Printer | null = null;
let isPrinterAvailable = false;

/**
 * Initialize printer on startup
 */
export const initializePrinter = () => {
  if (isPrinterDisabled()) {
    console.log("[Printer] Disabled by Development configuration.");
    isPrinterAvailable = false;
    return;
  }

  try {
    device =
      process.platform === "win32" ? new WindowsPrinterQueue() : new escpos.USB();
    printer = new escpos.Printer(device);
    isPrinterAvailable = true;
    console.log(
      process.platform === "win32"
        ? `✅ Windows printer queue siap: ${windowsPrinterName()}`
        : "✅ Printer USB terdeteksi dan siap digunakan."
    );
  } catch (error) {
    isPrinterAvailable = false;
    console.warn("⚠️ Printer USB tidak terdeteksi saat startup.");
  }
};

/**
 * Check if printer is available
 */
export const checkPrinterAvailable = (): boolean => {
  return isPrinterAvailable;
};

/**
 * Get printer device info
 */
export const getPrinterInfo = () => {
  return {
    available: isPrinterAvailable,
    hasDevice: device !== null,
    hasPrinter: printer !== null,
    ...(process.platform === "win32"
      ? { printerName: windowsPrinterName() }
      : {}),
  };
};

// Epson TM-T82 supports a 576-dot printable width on 80mm paper.
function setPaperWidth(printer: escpos.Printer) {
  const dots = 576;
  const nL = dots & 0xff;
  const nH = (dots >> 8) & 0xff;
  printer.raw(Buffer.from([0x1d, 0x57, nL, nH]));
}

export const resizeReceiptImageByHalf = (
  image: InstanceType<typeof escpos.Image>
): InstanceType<typeof escpos.Image> => {
  const raster = image.toRaster();
  const sourceWidth = raster.width * 8;
  let left = sourceWidth;
  let top = raster.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < raster.height; y += 1) {
    for (let byteX = 0; byteX < raster.width; byteX += 1) {
      const sourceByte = raster.data[y * raster.width + byteX];
      if (sourceByte === 0) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let bit = 0; bit < 8; bit += 1) {
        if ((sourceByte & (0x80 >> bit)) !== 0) {
          const x = byteX * 8 + bit;
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
      }
    }
  }
  if (right < left || bottom < top) {
    throw new Error("Receipt logo has no printable pixels.");
  }

  const width = Math.max(1, Math.floor((right - left + 1) / 2));
  const height = Math.max(1, Math.floor((bottom - top + 1) / 2));
  const pixels = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX = left + x * 2;
      const sourceY = top + y * 2;
      const sourceByte = raster.data[sourceY * raster.width + Math.floor(sourceX / 8)];
      const isBlack = (sourceByte & (0x80 >> (sourceX % 8))) !== 0;
      const target = (y * width + x) * 4;
      const shade = isBlack ? 0 : 255;
      pixels[target] = shade;
      pixels[target + 1] = shade;
      pixels[target + 2] = shade;
      pixels[target + 3] = 255;
    }
  }

  return new escpos.Image({ data: pixels, shape: [width, height, 4] });
};

const loadImage = (
  imagePath: string
): Promise<InstanceType<typeof escpos.Image>> =>
  new Promise((resolve, reject) => {
    escpos.Image.load(imagePath, (image) => {
      if (image instanceof Error) {
        reject(image);
        return;
      }
      resolve(image);
    });
  });

export const printerService = async ({
  cashierName,
  customerName,
  peiceHour,
  runningTimeSeconds,
  totalAmount,
  roomName,
  table,
}: PrinterData): Promise<void> => {
  if (isPrinterDisabled()) {
    throw new Error("Printer is disabled in this Development configuration.");
  }
  if (!isPrinterAvailable || !device || !printer) initializePrinter();
  if (!device || !printer) throw new Error("Printer is unavailable.");
  const hours = Math.floor(runningTimeSeconds / 3600);
  const minutes = Math.floor((runningTimeSeconds % 3600) / 60);

  try {
    await new Promise<void>((resolve, reject) => {
      device.open((error?: Error) => (error ? reject(error) : resolve()));
    });
    printer.raw(Buffer.from([0x1b, 0x40]));
    const image = resizeReceiptImageByHalf(
      await loadImage(path.resolve("src/assets/logo.png"))
    );
    setPaperWidth(printer);
    printer.align("CT");
    printer.raster(image);
    printer.marginLeft(5);
    printer
      .feed(1)
      .text("Alvaro Billiard")
      .text("Jl. belum di tanyaakn")
      .text("Kabupaten Sidrap")
      .text("WA Admin: 6285385003515")
      .text("--------------------------------");

    printer.align("LT");
    printer.text(`Kasir   : ${cashierName}`);
    printer.text(`Customer: ${customerName}`);
    printer.text(`Tanggal : ${new Date().toLocaleString("id-ID")}`);
    printer.text(`Ruangan : ${roomName}`);
    printer.text(`Meja.   : ${table}`);
    printer.text("--------------------------------");
    printer.text("Meja Billiard");
    printer.text(`${hours} Jam, ${minutes} Menit x ${peiceHour.toLocaleString("id-ID")}`);
    printer.text("--------------------------------");
    printer.align("RT");
    printer.text(`TOTAL : Rp ${totalAmount.toLocaleString("id-ID")}`);
    printer.text("--------------------------------");
    printer.align("CT");
    printer
      .feed(1)
      .text("Penasaran dengan skor kemarin?")
      .text("Balaskan dendammu di meja besok!")
      .feed(1)
      .text("Terima kasih telah bermain")
      .text("Selamat datang kembali")
      .feed(12);
    printer.marginLeft(0);
    await new Promise<void>((resolve, reject) => {
      printer!.close((error?: Error | null) =>
        error ? reject(error) : resolve()
      );
    });
  } catch (error) {
    isPrinterAvailable = false;
    device = null;
    printer = null;
    throw error;
  }
};


export interface CafeOrderData {
  id: string;
  customerName: string | null;
  tableName: string;
  paymentType: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  note: string | null;
  orderItems: Array<{
    id: string;
    quantity: number;
    price: number;
    status: string;
    product: {
      id: string;
      name: string;
      description: string;
      price: number;
      imageUrl: string;
    };
  }>;
}

export const printerCafeService = async (
  orderData: CafeOrderData
): Promise<void> => {
  if (isPrinterDisabled()) {
    throw new Error("Printer is disabled in this Development configuration.");
  }
  if (!isPrinterAvailable || !device || !printer) initializePrinter();
  if (!device || !printer) throw new Error("Printer is unavailable.");
  try {
    await new Promise<void>((resolve, reject) => {
      device.open((error?: Error) => (error ? reject(error) : resolve()));
    });
    printer.raw(Buffer.from([0x1b, 0x40]));
    const image = resizeReceiptImageByHalf(
      await loadImage(path.resolve("src/assets/logo.png"))
    );
    setPaperWidth(printer);
    printer.align("CT").raster(image).feed(1);
    printer.marginLeft(5);
    printer
      .text("Alvaro Billiard")
      .text("Jl. belum di tanyakan")
      .text("Kabupaten Sidrap")
      .text("WA Admin: +6285385003515")
      .text("--------------------------------")
      .align("LT")
      .text(`Tanggal : ${new Date(orderData.createdAt).toLocaleString("id-ID")}`)
      .text(`Meja    : ${orderData.tableName}`)
      .text(`Bayar   : ${orderData.paymentType}`)
      .text("--------------------------------");

    const maxLineWidth = 32;
    orderData.orderItems.forEach((item) => {
      const itemTotal = item.quantity * item.price;
      const itemLine = `${item.quantity}x ${item.product.name}`;
      const priceLine = `Rp ${itemTotal.toLocaleString("id-ID")}`;
      const spaces = maxLineWidth - itemLine.length - priceLine.length;
      const padding = spaces > 0 ? " ".repeat(spaces) : " ";
      printer!.text(itemLine + padding + priceLine);
    });
    printer
      .text("--------------------------------")
      .align("RT")
      .text(`TOTAL : Rp ${orderData.totalAmount.toLocaleString("id-ID")}`)
      .text("--------------------------------");

    printer.marginLeft(0).align("CT");
    if (orderData.paymentType === "qris") {
      const qrisImage = await loadImage(
        path.resolve("src/assets/qris-cafe.png")
      );
      printer.raster(qrisImage).feed(1);
    }
    printer.marginLeft(5);
    printer
      .feed(1)
      .text("Terima kasih")
      .text("Selamat datang kembali")
      .feed(12);
    printer.marginLeft(0);
    await new Promise<void>((resolve, reject) => {
      printer!.close((error?: Error | null) =>
        error ? reject(error) : resolve()
      );
    });
    console.log("[Printer] Receipt sent to printer queue.");
  } catch (error) {
    isPrinterAvailable = false;
    device = null;
    printer = null;
    throw error;
  }
};