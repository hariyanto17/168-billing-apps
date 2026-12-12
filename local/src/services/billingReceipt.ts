import {
  calculateFinalPayment,
  calculateHourlyRate,
  PricingTier,
  Promo,
} from "./priceCalculator";
import { printerService } from "./printer";
import { PaymentMethodEnum, PrinterData } from "../utils/interface";
import { logger } from "./logger";

export interface BillingReceiptInput {
  cashierName: string;
  paymentType: PaymentMethodEnum;
  customerName: string;
  relayNumber: number;
  startTime: Date;
  durationSeconds: number;
  pricingTiers: PricingTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  billingTimezone: string;
}

export const buildBillingReceipt = (
  input: BillingReceiptInput
): PrinterData => {
  const payment = calculateFinalPayment(
    {
      startTime: input.startTime,
      pricingTiers: input.pricingTiers,
      promos: input.promos,
      selectedPromoId: input.selectedPromoId,
      billingRuleSnapshot: { businessTimezone: input.billingTimezone },
    },
    input.durationSeconds
  );

  return {
    cashierName: input.cashierName,
    paymentType: input.paymentType,
    customerName: input.customerName,
    peiceHour: calculateHourlyRate(
      input.pricingTiers,
      input.startTime,
      input.billingTimezone
    ),
    runningTimeSeconds: input.durationSeconds,
    totalAmount: payment.amount,
    roomName: "Meja Billiard",
    table: `Meja ${input.relayNumber}`,
  };
};

export const printBillingReceipt = (input: BillingReceiptInput): void => {
  let receipt: PrinterData;
  try {
    receipt = buildBillingReceipt(input);
  } catch (error) {
    logger.error("[Printer] Could not prepare the billing receipt:", error);
    return;
  }

  void printerService(receipt).catch((error) =>
    logger.error("[Printer] Could not print the billing receipt:", error)
  );
};
