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
  (req: Request, res: Response) => {
    try {
        const { cashierName, customerName, peiceHour, runningTimeSeconds, totalAmount, roomName, table } = req.body;

        // Validasi input
        if (!cashierName || !customerName || peiceHour === undefined || runningTimeSeconds === undefined || totalAmount === undefined) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: cashierName, customerName, peiceHour, runningTimeSeconds, totalAmount"
              }
            );
        }

        // // Print receipt (will auto-initialize if needed)
        // printerService({
        //     cashierName,
        //     customerName,
        //     peiceHour: Number(peiceHour),
        //     runningTimeSeconds: Number(runningTimeSeconds),
        //     totalAmount: Number(totalAmount),
        //     roomName,
        //     table: table
        // });

        res.json({
            success: true,
            message: "Receipt berhasil dikirim ke printer"
        });
    } catch (error: any) {
        console.error("[API] Error printing receipt:", error);
        res.status(500).json({
            success: false,
            message: "Gagal mencetak receipt",
            error: error.message
        });
    }
});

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
  (req: Request, res: Response) => {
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

        // Print struk cafe (will auto-initialize if needed)
        printerCafeService(orderData);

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
