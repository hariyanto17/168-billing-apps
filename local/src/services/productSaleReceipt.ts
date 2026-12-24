import { ProductSaleReceiptData } from "../utils/interface";
import { logger } from "./logger";
import { enqueuePrinterTask, printerProductSaleService } from "./printer";

export const printProductSaleReceipt = (
  sale: ProductSaleReceiptData
): void => {
  void enqueuePrinterTask(async () => {
    await printerProductSaleService(sale);
    await printerProductSaleService(sale);
  }).catch((error) =>
    logger.error("[Printer] Could not print both product receipt copies:", error)
  );
};

export const printProductSalePreview = async (
  sale: ProductSaleReceiptData
): Promise<void> => {
  if (sale.payments.length > 0) {
    throw new Error("A temporary bill can only be printed before payment.");
  }
  await enqueuePrinterTask(() =>
    printerProductSaleService({ ...sale, isPreview: true })
  );
};
