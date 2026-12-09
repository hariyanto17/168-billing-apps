import { ARDUINO_RELAY_COUNT } from "../config/constants";

export type ArduinoRelayState = "ON" | "OFF";
export type ArduinoRelayStatus = Record<number, ArduinoRelayState>;

export { ARDUINO_RELAY_COUNT };

export const createRelayCommand = (
  channel: number,
  state: ArduinoRelayState
): string => {
  if (!Number.isInteger(channel) || channel < 1 || channel > ARDUINO_RELAY_COUNT) {
    throw new RangeError(
      `Arduino relay channel must be an integer from 1 to ${ARDUINO_RELAY_COUNT}.`
    );
  }
  return `${state} ${channel}`;
};

export const validateRelayResponse = (
  response: string,
  channel: number,
  state: ArduinoRelayState
): void => {
  const expected = `OK RELAY ${channel} ${state}`;
  if (response !== expected) {
    throw new Error(
      response.startsWith("ERROR ")
        ? `Arduino rejected relay command: ${response}`
        : `Unexpected Arduino relay response: ${response}`
    );
  }
};

export const parseArduinoStatus = (response: string): ArduinoRelayStatus => {
  const prefix = "OK STATUS ";
  if (!response.startsWith(prefix)) {
    throw new Error(`Unexpected Arduino STATUS response: ${response}`);
  }

  const entries = response.slice(prefix.length).split(",");
  if (entries.length !== ARDUINO_RELAY_COUNT) {
    throw new Error(
      `Expected ${ARDUINO_RELAY_COUNT} Arduino STATUS entries, received ${entries.length}.`
    );
  }

  const status: ArduinoRelayStatus = {};
  for (let index = 0; index < entries.length; index += 1) {
    const channel = index + 1;
    const entry = entries[index];
    const match = /^(\d+)=(ON|OFF)$/.exec(entry);
    if (!match || Number(match[1]) !== channel) {
      throw new Error(`Unexpected Arduino STATUS entry: ${entry}`);
    }
    status[channel] = match[2] === "ON" ? "ON" : "OFF";
  }

  return status;
};
