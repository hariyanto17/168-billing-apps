import { RelayData } from "@shared-types/common";

// In-memory relay state (serializable data only)
let relayState: Record<string, Omit<RelayData, 'timer'> & { timer?: never }> = {};
// In-memory timers, not persisted
const relayTimers: Record<string, NodeJS.Timeout | null> = {};

export const getRelayState = (): Record<string, Omit<RelayData, 'timer'>> => relayState;

export const getRelay = (key: string): RelayData | null => {
  if (!relayState[key]) return null;
  return {
    ...relayState[key],
    timer: relayTimers[key] || null,
  };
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
      pricingTiers: [],
      promos: [],
      tableId: tableId, // Assume key is tableId
      relay: 0,
      location: "vip1",
      customerName: "Guest",
      cashierName: 'cashier',
      paymentType: "bb",
      paymentOption: 'now',
    };
  }
  // Remove timer from updates if present
  const { timer, ...rest } = updates;
  relayState[tableId] = {
    ...relayState[tableId],
    ...rest,
  };
};

export const setRelayTimer = (
  tableId: string,
  timer: NodeJS.Timeout
): void => {
  relayTimers[tableId] = timer;
};

export const clearRelayTimer = (key: string): void => {
  if (relayTimers[key]) {
    clearTimeout(relayTimers[key]!);
    relayTimers[key] = null;
  }
};

export const resetRelay = (key: string): void => {
  console.log('resetRelay', key)
  if (relayState[key]) {
    relayState[key].on = false;
    relayState[key].endTime = null;
    relayState[key].startTime = new Date();
    relayTimers[key] = null;
    relayState[key].customerName = '';
    relayState[key].promoId = undefined;
    relayState[key].previousTransactionId = undefined;
    relayState[key].paymentType = "bb";
    relayState[key].paymentOption = 'now';
    relayState[key].cashierName = '';
  }
};