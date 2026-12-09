import { isHardwareDisabled } from "../config/hardwareMode";
import { sendArduinoCommand } from "../config/serial";
import {
  ArduinoRelayStatus,
  ARDUINO_RELAY_COUNT,
  createRelayCommand,
  parseArduinoStatus,
  validateRelayResponse,
} from "./arduinoProtocol";
import { logger } from "./logger";

export const sendRelay = async (
  relayNumber: number,
  on: boolean
): Promise<void> => {
  const state = on ? "ON" : "OFF";
  const command = createRelayCommand(relayNumber, state);

  if (isHardwareDisabled()) {
    logger.info(
      `[Relay] Hardware disabled - mock relay ${relayNumber} ${state}.`
    );
    return;
  }

  logger.info(`[Hardware] Sending Arduino command: ${command}`);
  const response = await sendArduinoCommand(command);
  validateRelayResponse(response, relayNumber, state);
  logger.info(`[Hardware] Arduino confirmed relay ${relayNumber} ${state}.`);
};

export const readRelayStatus = async (): Promise<ArduinoRelayStatus> => {
  if (isHardwareDisabled()) {
    throw new Error("Cannot read Arduino relay status while hardware is disabled.");
  }
  return parseArduinoStatus(await sendArduinoCommand("STATUS"));
};

export { ARDUINO_RELAY_COUNT };
