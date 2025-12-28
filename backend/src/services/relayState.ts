import { RELAY_COUNT } from "../config/constants";
import type { PricingTier, Promo } from "./priceCalculator";

export interface RelayData {
  on: boolean;
  endTime: number | null;
  startTime: number | null;
  timer: NodeJS.Timeout | null;
  metadata: any | null;
  pricingTiers: PricingTier[];
  promos: Promo[];
  pendingPayment?: {
    transactionId?: string;
    amount: number;
    customerName?: string;
    tableId?: string;
  } | null;
}

let relayState: Record<number, RelayData> = {};

export const initializeRelayState = (): void => {
  for (let i = 1; i <= RELAY_COUNT; i++) {
    relayState[i] = {
      on: false,
      endTime: null,
      startTime: null,
      timer: null,
      metadata: null,
      pricingTiers: [],
      promos: [],
    };
  }
};

export const getRelayState = (): Record<number, RelayData> => relayState;

export const getRelay = (relayNumber: number): RelayData | null => {
  if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
    return null;
  }
  return relayState[relayNumber] || null;
};

export const updateRelayState = (
  relayNumber: number,
  updates: Partial<RelayData>
): void => {
  if (relayState[relayNumber]) {
    relayState[relayNumber] = {
      ...relayState[relayNumber],
      ...updates,
    };
  }
};

export const setRelayTimer = (
  relayNumber: number,
  timer: NodeJS.Timeout
): void => {
  if (relayState[relayNumber]) {
    relayState[relayNumber].timer = timer;
  }
};

export const clearRelayTimer = (relayNumber: number): void => {
  if (relayState[relayNumber] && relayState[relayNumber].timer) {
    clearTimeout(relayState[relayNumber].timer);
    relayState[relayNumber].timer = null;
  }
};

export const resetRelay = (relayNumber: number): void => {
  if (relayState[relayNumber]) {
    relayState[relayNumber].on = false;
    relayState[relayNumber].endTime = null;
    relayState[relayNumber].startTime = null;
    relayState[relayNumber].metadata = null;
    relayState[relayNumber].timer = null;
  }
};
