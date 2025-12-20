import { RELAY_COUNT } from "../config/constants.js";

let relayState = {};

export const initializeRelayState = () => {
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

export const getRelayState = () => relayState;

export const getRelay = (relayNumber) => {
  if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
    return null;
  }
  return relayState[relayNumber];
};

export const updateRelayState = (relayNumber, updates) => {
  if (relayState[relayNumber]) {
    relayState[relayNumber] = {
      ...relayState[relayNumber],
      ...updates,
    };
  }
};

export const setRelayTimer = (relayNumber, timer) => {
  if (relayState[relayNumber]) {
    relayState[relayNumber].timer = timer;
  }
};

export const clearRelayTimer = (relayNumber) => {
  if (relayState[relayNumber] && relayState[relayNumber].timer) {
    clearTimeout(relayState[relayNumber].timer);
    relayState[relayNumber].timer = null;
  }
};

export const resetRelay = (relayNumber) => {
  if (relayState[relayNumber]) {
    relayState[relayNumber].on = false;
    relayState[relayNumber].endTime = null;
    relayState[relayNumber].startTime = null;
    relayState[relayNumber].metadata = null;
    relayState[relayNumber].timer = null;
  }
};
