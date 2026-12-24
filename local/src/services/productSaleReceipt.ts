import { ProductSaleReceiptData } from "../utils/interface";
import { logger } from "./logger";
import { printerProductSaleService } from "./printer";

export const printProductSaleReceipt = (
  sale: ProductSaleReceiptData
): void => {
  void printerProductSaleService(sale).catch((error) =>
    logger.error("[Printer] Could not print the product sale receipt:", error)
  );
};

export const printProductSalePreview = async (
  sale: ProductSaleReceiptData
): Promise<void> => {
  if (sale.payments.length > 0) {
    throw new Error("A temporary bill can only be printed before payment.");
  }
  await printerProductSaleService({ ...sale, isPreview: true });
};
