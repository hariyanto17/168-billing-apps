const DEFAULT_RELAY_COUNT = 16;

export const resolveRelayCount = (configuredValue: string | undefined): number => {
  const value = configuredValue?.trim();
  const relayCount = value ? Number(value) : DEFAULT_RELAY_COUNT;

  if (!Number.isSafeInteger(relayCount) || relayCount < 1) {
    throw new Error("RELAY_COUNT must be a positive integer.");
  }

  return relayCount;
};
