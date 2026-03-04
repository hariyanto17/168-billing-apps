
import { ERROR_CODE } from "../../../../shared/types/index";
import { RELAY_COUNT, mode } from "../../config/constants";
import { getSerialPort } from "../../config/serial";
import { AppError } from "../../utils/errorHandler";
import { ControlRequest } from "../../utils/interface";

export const controlService = async (data: ControlRequest["body"]) => {
  // Skip hardware commands in development mode
  if (mode === "development") {
    console.log(`[Relay] 🔧 Development mode - mock relay ${data.relay} ${data.on ? 'ON' : 'OFF'}`);
    return { relay: data.relay, status: data.on ? "ON" : "OFF" };
  }

  const port = getSerialPort();
  if (!port || !port.isOpen) {
    return new AppError(
      ERROR_CODE.SERVICE_UNAVAILABLE.code,
      "Port serial tidak tersedia",
    );
  }
  const { relay: relayNumber, on } = data;
  if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
    return new AppError(ERROR_CODE.BAD_REQUEST.code, "Nomor relay tidak valid");
  }

  const cmd = `R${relayNumber}_${on ? "ON" : "OFF"}\n`;
  await port.write(cmd, (err) => {
    if (err) {
      return new AppError(
        ERROR_CODE.INTERNAL_SERVER_ERROR.code,
        "Gagal mengirim perintah relay",
      );
    }
  });

  return { relay: relayNumber, status: on ? "ON" : "OFF" };
};
