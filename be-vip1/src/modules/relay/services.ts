import { RELAY_COUNT } from "../../config/constants";
import { getSerialPort } from "../../config/serial";
import { AppError } from "../../utils/errorHandler";
import { ControlRequest, ERROR_CODE } from "../../utils/interface";

export const controlService = async (data: ControlRequest["body"]) => {
  const port = getSerialPort();
  if (!port || !port.isOpen) {
    return new AppError(
      ERROR_CODE.SERVICE_UNAVAILABLE.code,
      "Port serial tidak tersedia",
    );
  }
  const { relayNumber, turnOn: on } = data;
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

  return { relayNumber, status: on ? "ON" : "OFF" };
};
