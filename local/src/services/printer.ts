/// <reference path="../escpos-usb.d.ts" />

import escpos from "escpos";
import USB from "escpos-usb";
import path from "path";
import {
  DailyFinanceSummaryPrintData,
  PrinterData,
  ProductSaleReceiptData,
} from "../utils/interface";
import { mode } from "../config/constants";
import { windowsPrinterName, WindowsPrinterQueue } from "./windowsPrinterQueue";

escpos.USB = USB;

let device: any = null;
let printer: escpos.Printer | null = null;
let isPrinterAvailable = false;
let printerQueue: Promise<void> = Promise.resolve();

export const enqueuePrinterTask = <T>(
  task: () => Promise<T>
): Promise<T> => {
  const result = printerQueue.then(task, task);
  printerQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

/**
 * Initialize printer on startup
 */
export const initializePrinter = () => {
  // Skip printer initialization in development mode
  if (mode === "development") {
    console.log("[Printer] 🔧 Development mode - skipping printer initialization");
    isPrinterAvailable = false;
    return;
  }

  try {
    device = createPrinterDevice();
    printer = new escpos.Printer(device);
    isPrinterAvailable = true;
    console.log(
      process.platform === "win32"
        ? `✅ Windows printer queue configured: ${windowsPrinterName()}`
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

function setPaperWidth(printer: escpos.Printer) {
  const dots = 576;
  const nL = dots & 0xff;
  const nH = (dots >> 8) & 0xff;
  printer.raw(Buffer.from([0x1d, 0x57, nL, nH]));
}

const createPrinterDevice = () =>
  process.platform === "win32" ? new WindowsPrinterQueue() : new escpos.USB();

const resetPrinter = (activePrinter: escpos.Printer): void => {
  activePrinter.raw(Buffer.from([0x1b, 0x40]));
};

const openPrinter = (activeDevice: any): Promise<void> =>
  new Promise((resolve, reject) => {
    activeDevice.open((error?: Error | null) =>
      error ? reject(error) : resolve()
    );
  });

const closePrinter = (activePrinter: escpos.Printer): Promise<void> =>
  new Promise((resolve, reject) => {
    activePrinter.close((error?: Error | null) =>
      error ? reject(error) : resolve()
    );
  });

const loadReceiptImage = (
  imagePath: string
): Promise<InstanceType<typeof escpos.Image>> =>
  new Promise((resolve, reject) => {
    escpos.Image.load(imagePath, (image: any) => {
      if (image instanceof Error) {
        reject(image);
        return;
      }
      resolve(image);
    });
  });

const printReceiptHeader = async (activePrinter: escpos.Printer): Promise<void> => {
  const image = await loadReceiptImage(path.resolve("src/assets/logo.png"));

  setPaperWidth(activePrinter);
  activePrinter.align("CT");
  activePrinter.raster(resizeReceiptLogo(image));
  activePrinter.marginLeft(5);
  activePrinter
    .feed(1)
    .text("Alvaro Billiard")
    .text("Jalan Poros Sengkang")
    .text("Belakang Klinik Muhajir")
    .text("Desa Kalosi Kec. Dua Pitue")
    .text("Kab. Sidrap")
    .text("WA Admin: +6285385003515")
    .text("IG: @alvarobilliard")
    .text("--------------------------------");
};

const formatPaymentMethod = (paymentType: string): string =>
  paymentType === "tunai" ? "CASH" : paymentType.toLocaleUpperCase("id-ID");

export const resizeReceiptLogo = (
  image: InstanceType<typeof escpos.Image>,
  scale = 0.4
): InstanceType<typeof escpos.Image> => {
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1) {
    throw new RangeError("Receipt logo scale must be greater than 0 and at most 1.");
  }

  const raster = image.toRaster();
  const sourceWidth = raster.width * 8;
  const sourceHeight = raster.height;
  let left = sourceWidth;
  let top = sourceHeight;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < sourceHeight; y += 1) {
    for (let byteX = 0; byteX < raster.width; byteX += 1) {
      const sourceByte = raster.data[y * raster.width + byteX];
      if (sourceByte === 0) continue;
      for (let bit = 0; bit < 8; bit += 1) {
        if ((sourceByte & (0x80 >> bit)) !== 0) {
          const x = byteX * 8 + bit;
          left = Math.min(left, x);
          right = Math.min(sourceWidth - 1, Math.max(right, x));
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
  }

  if (right < left || bottom < top) {
    throw new Error("Receipt logo has no printable pixels.");
  }

  const croppedWidth = right - left + 1;
  const croppedHeight = bottom - top + 1;
  const width = Math.max(1, Math.floor(croppedWidth * scale));
  const height = Math.max(1, Math.floor(croppedHeight * scale));
  const pixels = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX =
        left + Math.min(croppedWidth - 1, Math.floor(x / scale));
      const sourceY =
        top + Math.min(croppedHeight - 1, Math.floor(y / scale));
      const sourceByte =
        raster.data[sourceY * raster.width + Math.floor(sourceX / 8)];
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

export const printerService = async ({
  cashierName,
  paymentType,
  customerName,
  peiceHour,
  runningTimeSeconds,
  totalAmount,
  roomName,
  table,
  productItems,
  isPreview,
}: PrinterData): Promise<void> => {
  if (mode === "development") {
    console.log("[Printer] 🔧 Development mode - skipping print operation");
    return;
  }

  if (!isPrinterAvailable || !device || !printer) {
    try {
      device = createPrinterDevice();
      printer = new escpos.Printer(device);
      isPrinterAvailable = true;
      console.log("✅ Printer berhasil di-initialize.");
    } catch (error) {
      isPrinterAvailable = false;
      device = null;
      printer = null;
      throw error;
    }
  }

  const hours = Math.floor(runningTimeSeconds / 3600);
  const minutes = Math.floor((runningTimeSeconds % 3600) / 60);

  const activeDevice = device;
  const activePrinter = printer;

  try {
    await openPrinter(activeDevice);
    resetPrinter(activePrinter);
    await printReceiptHeader(activePrinter);

    if (isPreview) {
      activePrinter
        .align("CT")
        .text("BILL SEMENTARA - BELUM DIBAYAR")
        .align("LT");
    }
    activePrinter.align("LT").text(`Kasir   : ${cashierName}`);
    if (!isPreview) {
      activePrinter.text(`Metode pembayaran: ${formatPaymentMethod(paymentType)}`);
    }
    activePrinter
      .text(`Customer: ${customerName}`)
      .text(`Tanggal : ${new Date().toLocaleString("id-ID")}`)
      .text(`Ruangan : ${roomName}`)
      .text(`Meja.   : ${table}`)
      .text("--------------------------------")
      .text("Meja Billiard")
      .text(`${hours} Jam, ${minutes} Menit x ${peiceHour.toLocaleString("id-ID")}`)
      .text("--------------------------------");
    if (productItems?.length) {
      activePrinter.align("LT").text("Cafe");
      productItems.forEach((item) => {
        activePrinter
          .align("LT")
          .text(`${item.quantity}x ${item.productName}`)
          .align("RT")
          .text(`Rp ${item.lineTotal.toLocaleString("id-ID")}`);
      });
    }
    activePrinter
      .text("--------------------------------")
      .align("RT")
      .text(`TOTAL : Rp ${totalAmount.toLocaleString("id-ID")}`)
      .text("--------------------------------")
      .align("CT")
      .feed(1);
    if (isPreview) {
      activePrinter.text("Bukan bukti pembayaran");
    } else {
      activePrinter
        .text("Penasaran dengan skor kemarin?")
        .text("Balaskan dendammu di meja besok!")
        .feed(1)
        .text("Terima kasih telah bermain")
        .text("Selamat datang kembali");
    }
    activePrinter.marginLeft(0);

    resetPrinter(activePrinter);
    activePrinter.cut(false, 6);
    await closePrinter(activePrinter);
    console.log("[Printer] Billing receipt sent to printer.");
  } catch (error) {
    console.error("[Printer] Billing receipt failed:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
    throw error;
  }
};

export const printerProductSaleService = async (
  sale: ProductSaleReceiptData
): Promise<void> => {
  if (mode === "development") {
    console.log("[Printer] 🔧 Development mode - skipping print operation");
    return;
  }

  if (!isPrinterAvailable || !device || !printer) {
    try {
      device = createPrinterDevice();
      printer = new escpos.Printer(device);
      isPrinterAvailable = true;
    } catch (error) {
      isPrinterAvailable = false;
      device = null;
      printer = null;
      throw error;
    }
  }

  const activeDevice = device;
  const activePrinter = printer;
  const orderTypeLabels: Record<string, string> = {
    table: "Meja",
    cafe: "Cafe",
    courier: "Kurir",
  };
  const orderTypeLabel = sale.orderType
    ? orderTypeLabels[sale.orderType]
    : "Cafe";
  if (!orderTypeLabel) {
    throw new Error("Product sale has an invalid order type.");
  }

  try {
    await openPrinter(activeDevice);
    resetPrinter(activePrinter);
    await printReceiptHeader(activePrinter);

    if (sale.isPreview) {
      activePrinter
        .align("CT")
        .text("BILL SEMENTARA - BELUM DIBAYAR")
        .align("LT");
    }
    activePrinter
      .align("LT")
      .text(`Tanggal : ${new Date(sale.createdAt).toLocaleString("id-ID")}`)
      .text(`Kasir   : ${sale.cashierName}`)
      .text(`Jenis   : ${orderTypeLabel}`);
    if (sale.customerName) {
      activePrinter.text(`Customer: ${sale.customerName}`);
    }
    if (!sale.isPreview) {
      activePrinter.text(
        `Metode pembayaran: ${[...new Set(sale.payments.map((payment) => formatPaymentMethod(payment.paymentType)))].join("/")}`
      );
    }
    activePrinter.text("--------------------------------");

    sale.items.forEach((item) => {
      activePrinter
        .align("LT")
        .text(`${item.quantity}x ${item.productName}`)
        .align("RT")
        .text(`Rp ${item.lineTotal.toLocaleString("id-ID")}`);
    });

    activePrinter
      .align("LT")
      .text("--------------------------------")
      .align("RT")
      .text(`TOTAL : Rp ${sale.totalAmount.toLocaleString("id-ID")}`)
      .align("LT");
    if (sale.note) activePrinter.text(`Catatan: ${sale.note}`);

    activePrinter.align("CT").feed(1);
    if (sale.isPreview) {
      activePrinter.text("Bukan bukti pembayaran");
    } else {
      activePrinter
        .text("Terima kasih")
        .text("Selamat datang kembali");
    }
    activePrinter.marginLeft(0);

    resetPrinter(activePrinter);
    activePrinter.cut(false, 6);
    await closePrinter(activePrinter);
    console.log("[Printer] Product sale receipt sent to printer.");
  } catch (error) {
    console.error("[Printer] Product sale receipt failed:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
    throw error;
  }
};

export const printerDailyFinanceSummaryService = async (
  summary: DailyFinanceSummaryPrintData
): Promise<void> => {
  if (mode === "development") {
    console.log("[Printer] 🔧 Development mode - skipping print operation");
    return;
  }

  if (!isPrinterAvailable || !device || !printer) {
    try {
      device = createPrinterDevice();
      printer = new escpos.Printer(device);
      isPrinterAvailable = true;
    } catch (error) {
      isPrinterAvailable = false;
      device = null;
      printer = null;
      throw error;
    }
  }

  const activeDevice = device;
  const activePrinter = printer;
  const printAmountLine = (label: string, amount: number): void => {
    const formattedAmount = `Rp ${amount.toLocaleString("id-ID")}`;
    const paddingLength = 32 - label.length - formattedAmount.length;
    if (paddingLength > 0) {
      activePrinter
        .align("LT")
        .text(`${label}${" ".repeat(paddingLength)}${formattedAmount}`);
      return;
    }
    activePrinter.align("LT").text(label).align("RT").text(formattedAmount);
  };

  try {
    await openPrinter(activeDevice);
    resetPrinter(activePrinter);
    await printReceiptHeader(activePrinter);
    activePrinter
      .align("CT")
      .text("RINGKASAN HARIAN")
      .text(summary.dateLabel)
      .align("LT")
      .text(`Kasir: ${summary.cashierName}`)
      .text("--------------------------------");
    const rows: Array<[string, number]> = [
      ["Meja (Tunai)", summary.meja.tunai],
      ["Meja (Transfer)", summary.meja.transfer],
      ["Alcohol (Tunai)", summary.alcohol.tunai],
      ["Alcohol (Transfer)", summary.alcohol.transfer],
      ["Produk (Tunai)", summary.produk.tunai],
      ["Produk (Transfer)", summary.produk.transfer],
    ];
    rows.forEach(([label, amount]) => printAmountLine(label, amount));
    activePrinter.text("--------------------------------");
    printAmountLine("TOTAL HARIAN", summary.total);
    activePrinter.align("CT").feed(1).text("Rekap pemasukan").marginLeft(0);

    resetPrinter(activePrinter);
    activePrinter.cut(false, 6);
    await closePrinter(activePrinter);
    console.log("[Printer] Daily finance summary sent to printer.");
  } catch (error) {
    console.error("[Printer] Daily finance summary failed:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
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

export const printerCafeService = (orderData: CafeOrderData) => {


    // Always try to initialize if not available
  if (!isPrinterAvailable || !device || !printer) {
    try {
      device = createPrinterDevice();
      printer = new escpos.Printer(device);
      isPrinterAvailable = true;
      console.log("✅ Printer berhasil di-initialize.");
    } catch (error) {
      console.error("❌ Gagal mencetak: Printer tidak ditemukan.");
      isPrinterAvailable = false;
      device = null;
      printer = null;
      return;
    }
  }

  try {
    device.open((error: Error) => {
      if (error) {
        console.error("❌ Gagal membuka koneksi printer:", error);
        device = null;
        printer = null;
        isPrinterAvailable = false;
        return;
      }

      const imagePath = path.resolve("src/assets/logo.png");

      resetPrinter(printer!);
      setPaperWidth(printer!);

      escpos.Image.load(imagePath, (image: any) => {
        // ================= LOGO =================
        printer!.align("CT");
        printer!.raster(resizeReceiptLogo(image));
        printer!.marginLeft(5);

        // ================= HEADER =================
        printer!
          .feed(1)
          .text("Alvaro Billiard")
          .text("Jalan Poros Sengkang")
          .text("Belakang Klinik Muhajir")
          .text("Desa Kalosi Kec. Dua Pitue")
          .text("Kab. Sidrap")
          .text("WA Admin: +6285385003515")
          .text("IG: @alvarobilliard")
          .text("--------------------------------");

        // ================= INFO =================
        printer!.align("LT");
        printer!.text(`Tanggal : ${new Date(orderData.createdAt).toLocaleString("id-ID")}`);
        printer!.text(`Meja    : ${orderData.tableName}`);
        printer!.text(`Bayar   : ${orderData.paymentType}`);
        printer!.text("--------------------------------");

        // ================= BILLING =================
        const maxLineWidth = 32;
        orderData.orderItems.forEach((item) => {
          const itemTotal = item.quantity * item.price;
          const itemLine = `${item.quantity}x ${item.product.name}`;
          const priceLine = `Rp ${itemTotal.toLocaleString("id-ID")}`;
          const spaces = maxLineWidth - itemLine.length - priceLine.length;
          const padding = spaces > 0 ? " ".repeat(spaces) : " ";
          printer!.text(itemLine + padding + priceLine);
        });
        printer!.text("--------------------------------");

        // ================= TOTAL =================
        printer!.align("RT");
        printer!.text(`TOTAL : Rp ${orderData.totalAmount.toLocaleString("id-ID")}`);
        printer!.text("--------------------------------");

        const printFooter = () => {
          printer!.align("CT");
          printer!
            .feed(1)
            .text("Terima kasih")
            .text("Selamat datang kembali")
            .marginLeft(0);
          resetPrinter(printer!);
          printer!.cut(false, 6);
          printer!
            .close();
          console.log('[Printer] ✅ Print complete, paper cut');
        };

        printFooter();
      });
    });
  } catch (error) {
    console.error("❌ Gagal mengakses printer:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
  }

};