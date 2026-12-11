import { Router, Request, Response } from "express";
import { printerService, checkPrinterAvailable, initializePrinter, getPrinterInfo, printerCafeService, CafeOrderData } from "../services/printer";
import { requireLocalAuth, requireLocalPermission } from "../middleware/auth";

const router = Router();

/**
 * POST /api/print
 * Endpoint untuk print receipt dari aplikasi lain
 * Body: { cashierName, customerName, peiceHour, runningTimeSeconds, totalAmount }
 */
router.post(
  "/print",
  requireLocalAuth,
  requireLocalPermission("printer:manage"),
  async (req: Request, res: Response) => {
    try {
      const {
        cashierName,
        customerName,
        peiceHour,
        runningTimeSeconds,
        totalAmount,
        roomName,
        table,
      } = req.body ?? {};
      const numericValues = [
        Number(peiceHour),
        Number(runningTimeSeconds),
        Number(totalAmount),
      ];
      if (
        typeof cashierName !== "string" ||
        !cashierName.trim() ||
        typeof customerName !== "string" ||
        !customerName.trim() ||
        typeof roomName !== "string" ||
        !roomName.trim() ||
        typeof table !== "string" ||
        !table.trim() ||
        [peiceHour, runningTimeSeconds, totalAmount].some(
          (value) => value === undefined || value === null || value === ""
        ) ||
        numericValues.some((value) => !Number.isFinite(value) || value < 0)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid cashier, customer, room, table, price, duration, and total are required.",
        });
      }

      await printerService({
        cashierName: cashierName.trim(),
        customerName: customerName.trim(),
        peiceHour: numericValues[0],
        runningTimeSeconds: numericValues[1],
        totalAmount: numericValues[2],
        roomName: roomName.trim(),
        table: table.trim(),
      });
      res.json({
        success: true,
        message: "Receipt berhasil dikirim ke antrean printer.",
      });
    } catch (error) {
      console.error("[API] Error printing receipt:", error);
      res.status(500).json({
        success: false,
        message: "Gagal mencetak receipt",
        error: error instanceof Error ? error.message : "Unknown printer error",
      });
    }
  }
);

/**
 * GET /api/printer/status
 * Check status printer
 */
router.get(
  "/printer/status",
  requireLocalAuth,
  requireLocalPermission("printer:manage"),
  (req: Request, res: Response) => {
    const available = checkPrinterAvailable();
    const info = getPrinterInfo();
    res.json({
        success: true,
        available,
        info,
        message: available ? "Printer tersedia" : "Printer tidak tersedia"
      }
    );
});

/**
 * POST /api/printer/reinitialize
 * Force reinitialize printer
 */
router.post(
  "/printer/reinitialize",
  requireLocalAuth,
  requireLocalPermission("printer:manage"),
  (req: Request, res: Response) => {
    try {
        initializePrinter();
        const available = checkPrinterAvailable();
        res.json({
            success: true,
            available,
            message: available ? "Printer berhasil di-initialize" : "Printer tidak ditemukan"
          }
        );
    } catch (error: any) {
        res.status(500).json({
            success: false,
            message: "Gagal reinitialize printer",
            error: error.message
        });
    }
});



/**
 * POST /api/printer/cafe
 * Endpoint untuk print struk cafe
 * Body: CafeOrderData (id, customerName, tableName, paymentType, status, totalAmount, createdAt, updatedAt, note, orderItems)
 */
router.post(
  "/cafe",
  requireLocalAuth,
  requireLocalPermission("printer:manage"),
  async (req: Request, res: Response) => {
    try {
        const orderData: CafeOrderData = req.body;

        // Validasi input
        if (!orderData.id || !orderData.totalAmount || !orderData.orderItems || !Array.isArray(orderData.orderItems)) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: id, totalAmount, orderItems"
              }
            );
        }

        await printerCafeService(orderData);

        res.json({
            success: true,
            message: "Struk cafe berhasil dikirim ke printer"
        });
    } catch (error: any) {
        console.error("[API] Error printing cafe receipt:", error);
        res.status(500).json({
            success: false,
            message: "Gagal mencetak struk cafe",
            error: error.message
        });
    }
});

export default router;
