/// <reference path="../escpos-usb.d.ts" />

import escpos from "escpos";
import USB from "escpos-usb";
import path from "path";
import { PrinterData } from "../utils/interface";
import { mode } from "../config/constants";

escpos.USB = USB;

let device: any = null;
let printer: escpos.Printer | null = null;
let isPrinterAvailable = false;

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
    device = new escpos.USB();
    printer = new escpos.Printer(device);
    isPrinterAvailable = true;
    console.log("✅ Printer USB terdeteksi dan siap digunakan.");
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
    hasPrinter: printer !== null
  };
};

// ⚠️ Untuk 58mm Epson TM-T20III
function setPaperWidth(printer: escpos.Printer) {
  // GS W nL nH → optional, kamu sudah aman
  const dots = 400;
  const nL = dots & 0xff;
  const nH = (dots >> 8) & 0xff;
  printer.raw(Buffer.from([0x1d, 0x57, nL, nH]));
}

export const printerService = ({ cashierName, customerName, peiceHour, runningTimeSeconds, totalAmount, roomName, table }: PrinterData) => {
  // Skip printing in development mode
  if (mode === "development") {
    console.log("[Printer] 🔧 Development mode - skipping print operation");
    console.log("[Printer] Mock print data:", { cashierName, customerName, table, totalAmount });
    return;
  }

  // Always try to initialize if not available
  if (!isPrinterAvailable || !device || !printer) {
    try {
      device = new escpos.USB();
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

  const hours = Math.floor(runningTimeSeconds / 3600);
  const minutes = Math.floor((runningTimeSeconds % 3600) / 60);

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

      setPaperWidth(printer!);

      escpos.Image.load(imagePath, (image: any) => {
        // ================= LOGO =================
        printer!.align("CT");
        printer!.image(image, "D24");

        // ================= HEADER =================
        printer!
          .feed(1)
          .text("168 BILLIARD & CAFE")
          .text("Jl. Jend. Sudirman")
          .text("Kabupaten Bone")
          .text("WA Admin: 085175174604")
          .text("--------------------------------");

        // ================= INFO =================
        printer!.align("LT");
        printer!.text(`Kasir   : ${cashierName}`);
        printer!.text(`Customer: ${customerName}`);
        printer!.text(`Tanggal : ${new Date().toLocaleString("id-ID")}`);
        printer!.text(`Ruangan : ${roomName}`);
        printer!.text(`Meja.   : ${table}`);
        printer!.text("--------------------------------");

        // ================= BILLING =================

        printer!.text("Meja Billiard");
        printer!.text(`${hours} Jam, ${minutes} Menit x ${peiceHour.toLocaleString("id-ID")}`);
        printer!.text("--------------------------------");

        // ================= TOTAL =================
        printer!.align("RT");
        printer!.text(`TOTAL : Rp ${totalAmount.toLocaleString("id-ID")}`);
        printer!.text("--------------------------------");

        // ================= FOOTER =================
        printer!.align("CT");
        printer!
          .feed(1)
          .text("Penasaran dengan skor kemarin?")
          .text("Balaskan dendammu di meja besok!")
          .feed(1)
          .text("Terima kasih telah bermain")
          .text("Selamat datang kembali")
          .feed(2)
          .cut()
          .close();
      });
    });
  } catch (error) {
    console.error("❌ Gagal mengakses printer:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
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
      device = new escpos.USB();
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

      setPaperWidth(printer!);

      escpos.Image.load(imagePath, (image: any) => {
        // ================= LOGO =================
        printer!.align("CT");
        printer!.image(image, "D24");

        // ================= HEADER =================
        printer!
          .feed(1)
          .text("168 BILLIARD & CAFE")
          .text("Jl. Jend. Sudirman")
          .text("Kabupaten Bone")
          .text("WA Admin: 085175174604")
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
            .feed(3)
            .cut()
            .close();
          console.log('[Printer] ✅ Print complete, paper cut');
        };

        if (orderData.paymentType === "qris") {
          const qrisImagePath = path.resolve("src/assets/qris-cafe.png");
          escpos.Image.load(qrisImagePath, (qrisImage: any) => {
            printer!.align("CT");
            printer!.image(qrisImage, "D24");
            printer!.feed(1);
            printFooter();
          });
        } else {
          printFooter();
        }
      });
    });
  } catch (error) {
    console.error("❌ Gagal mengakses printer:", error);
    device = null;
    printer = null;
    isPrinterAvailable = false;
  }

};