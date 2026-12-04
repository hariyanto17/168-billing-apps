import { RelayData } from "@shared-types/common";

// Constants
export const DEFAULT_CUSTOMER_NAME = null; // Must be provided when turning on relay

// In-memory relay state (serializable data only)
let relayState: Record<string, Omit<RelayData, 'timer'> & { timer?: never }> = {};
// In-memory timers, not persisted
const relayTimers: Record<string, NodeJS.Timeout | null> = {};
const relayOperationTails = new Map<string, Promise<void>>();

export const getRelayState = (): Record<string, Omit<RelayData, 'timer'>> => relayState;

export const getRelayStartRejection = (
  relay: Omit<RelayData, "timer"> | undefined,
  isExtension: boolean
): string | null => {
  if (relay?.billingSessionId && !relay.on) {
    return "Previous billing session is still being finalized. Please retry shortly.";
  }
  if (relay?.on && !isExtension) {
    return "Relay is already active. Use the extension action to add time.";
  }
  if (isExtension && !relay?.on) {
    return "Cannot extend an inactive relay.";
  }
  if (isExtension && !relay?.billingSessionId) {
    return "Active relay has no persisted billing session.";
  }
  return null;
};

export const withRelayLocks = async <T>(
  keys: string[],
  operation: () => Promise<T>
): Promise<T> => {
  const orderedKeys = [...new Set(keys)].sort();
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const predecessors = orderedKeys.map(
    (key) => relayOperationTails.get(key) ?? Promise.resolve()
  );
  const tail = Promise.all(predecessors).then(() => gate);

  for (const key of orderedKeys) {
    relayOperationTails.set(key, tail);
  }
  await Promise.all(predecessors);

  try {
    return await operation();
  } finally {
    release();
    for (const key of orderedKeys) {
      if (relayOperationTails.get(key) === tail) {
        relayOperationTails.delete(key);
      }
    }
  }
};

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
      location: "vip2",
      customerName: DEFAULT_CUSTOMER_NAME,  // Default to null - must be provided when turning on relay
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
  // Clear any existing timer before setting a new one to prevent
  // old timers from interfering with new timers (e.g., when manually
  // turning off relay and turning it back on for a different player)
  if (relayTimers[tableId]) {
    clearTimeout(relayTimers[tableId]!);
    relayTimers[tableId] = null;
  }
  relayTimers[tableId] = timer;
};

export const clearRelayTimer = (key: string): void => {
  if (relayTimers[key]) {
    clearTimeout(relayTimers[key]!);
    relayTimers[key] = null;
  }
};

export const resetRelay = (key: string): void => {
  if (relayState[key]) {
    relayState[key].on = false;
    relayState[key].endTime = null;
    relayState[key].startTime = new Date();
    // Clear any existing timer when resetting the relay
    if (relayTimers[key]) {
      clearTimeout(relayTimers[key]!);
      relayTimers[key] = null;
    }
    relayState[key].customerName = null;
    relayState[key].promoId = undefined;
    relayState[key].selectedPromoId = undefined;
    relayState[key].billingSessionId = undefined;
    relayState[key].previousTransactionId = undefined;
    relayState[key].paymentType = "bb";
    relayState[key].paymentOption = 'now';
    relayState[key].cashierName = '';
  }
};