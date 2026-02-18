import { RelayData } from "@shared-types/common";

let relayState: Record<string, RelayData> = {};
export const getRelayState = (): Record<string, RelayData> => relayState;

export const getRelay = (key: string): RelayData | null => {
  return relayState[key] || null;
};

export const updateRelayState = (
  tableId: string,
  updates: Partial<RelayData>
): void => {
  if (!relayState[tableId]) {
    relayState[tableId] = {
      on: false,
      endTime: null,
      startTime: new Date(),
      timer: null,
      pricingTiers: [],
      promos: [],
      tableId: tableId, // Assume key is tableId
      relay: 0,
      location: "vip1",
      customerName: "Guest",
      cashierName: 'cashier',
      paymentType: "bb",
      paymentOption: 'now'
    };
  }
  relayState[tableId] = {
    ...relayState[tableId],
    ...updates,
  };
};

export const setRelayTimer = (
  tableId: string,
  timer: NodeJS.Timeout
): void => {
  if (relayState[tableId]) {
    relayState[tableId].timer = timer;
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
    relayState[key].startTime = new Date();
    relayState[key].timer = null;
    relayState[key].customerName = '';
    relayState[key].promoId = undefined;
    relayState[key].previousTransactionId = undefined;
    relayState[key].paymentType = "bb";
    relayState[key].paymentOption = 'now';
    relayState[key].cashierName = '';
  }
};
