import type { PricingTier, Promo } from "./priceCalculator";

export interface RelayData {
  on: boolean;
  endTime: number | null;
  startTime: number | null;
  timer: NodeJS.Timeout | null;
  pricingTiers: PricingTier[];
  promos: Promo[];
  customerName: string;
  tableId: string;
  relay: number;
  location: string;
  promoId?: string
  previousTransactionId?: string | null;
  paymentType: "tunai" | "qris" | "bb";
  paymentOption: string;
  createBy: string;
}

let relayState: Record<string, RelayData> = {};

export const getRelayState = (): Record<string, RelayData> => relayState;

export const getRelay = (key: string): RelayData | null => {
  return relayState[key] || null;
};

export const updateRelayState = (
  key: string,
  updates: Partial<RelayData>
): void => {
  if (!relayState[key]) {
    relayState[key] = {
      on: false,
      endTime: null,
      startTime: null,
      timer: null,
      pricingTiers: [],
      promos: [],
      tableId: key, // Assume key is tableId
      relay: 0, // Will be updated
      location: "", // Will be updated
      customerName: "Guest",
      createBy: 'cashier',
      paymentType: "bb",
      paymentOption: ''
    };
  }
  relayState[key] = {
    ...relayState[key],
    ...updates,
  };
};

export const setRelayTimer = (
  key: string,
  timer: NodeJS.Timeout
): void => {
  if (relayState[key]) {
    relayState[key].timer = timer;
  }
};

export const clearRelayTimer = (key: string): void => {
  if (relayState[key] && relayState[key].timer) {
    clearTimeout(relayState[key].timer);
    relayState[key].timer = null;
  }
};

export const resetRelay = (key: string): void => {
  if (relayState[key]) {
    relayState[key].on = false;
    relayState[key].endTime = null;
    relayState[key].startTime = null;
    relayState[key].timer = null;
    relayState[key].customerName = '';
    relayState[key].promoId = undefined;
    relayState[key].previousTransactionId = undefined;
    relayState[key].paymentType = "bb";
    relayState[key].paymentOption = '';
    relayState[key].createBy = '';
  }
};
