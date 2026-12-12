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
