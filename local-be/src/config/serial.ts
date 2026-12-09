import { SerialPort } from "serialport";
import { DEFAULT_PORT, SERIAL_BAUD_RATE } from "./constants";
import { isHardwareDisabled } from "./hardwareMode";
import { logger } from "../services/logger";

type PendingResponse = {
  resolve: (line: string) => void;
  reject: (error: Error) => void;
};

const STARTUP_GRACE_MS = 1500;
const RESPONSE_TIMEOUT_MS = 1500;
const MAX_RECONNECT_DELAY_MS = 30000;
const MAX_RESPONSE_LENGTH = 256;

let port: SerialPort | null = null;
let readyPort: SerialPort | null = null;
let opening: Promise<SerialPort | null> | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;
let responseBuffer = "";
let pendingResponse: PendingResponse | null = null;
let commandQueue: Promise<void> = Promise.resolve();

const clearReconnectTimer = (): void => {
  if (!reconnectTimer) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
};

const scheduleReconnect = (): void => {
  if (reconnectTimer) return;

  reconnectAttempts += 1;
  const delay = Math.min(
    1000 * 2 ** (reconnectAttempts - 1),
    MAX_RECONNECT_DELAY_MS
  );
  logger.info(
    `[Serial] Reconnecting in ${delay}ms (attempt ${reconnectAttempts}).`
  );

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void initializeSerialPort();
  }, delay);
};

const rejectPendingResponse = (error: Error): void => {
  const active = pendingResponse;
  pendingResponse = null;
  active?.reject(error);
};

const handleLine = (line: string): void => {
  const active = pendingResponse;
  if (active) {
    pendingResponse = null;
    active.resolve(line);
    return;
  }

  logger.warn(`[Serial] Unexpected Arduino response: ${line}`);
};

const invalidateConnection = (activePort: SerialPort, error: Error): void => {
  if (port !== activePort) return;

  port = null;
  readyPort = null;
  responseBuffer = "";
  rejectPendingResponse(error);

  if (!activePort.isOpen) {
    scheduleReconnect();
    return;
  }

  activePort.close((closeError) => {
    if (closeError) {
      logger.error("[Serial] Failed to close uncertain Arduino connection:", closeError);
    }
    scheduleReconnect();
  });
};

const receiveData = (activePort: SerialPort, chunk: Buffer): void => {
  if (port !== activePort) return;

  responseBuffer += chunk.toString("utf8");
  if (responseBuffer.length > MAX_RESPONSE_LENGTH && !responseBuffer.includes("\n")) {
    invalidateConnection(
      activePort,
      new Error("Arduino response exceeded the maximum line length.")
    );
    return;
  }

  let newlineIndex = responseBuffer.indexOf("\n");
  while (newlineIndex >= 0) {
    const line = responseBuffer.slice(0, newlineIndex).replace(/\r$/, "");
    responseBuffer = responseBuffer.slice(newlineIndex + 1);
    handleLine(line);
    newlineIndex = responseBuffer.indexOf("\n");
  }
};

const exchange = (
  activePort: SerialPort,
  command: string,
  timeoutMs: number
): Promise<string> =>
  new Promise((resolve, reject) => {
    if (port !== activePort || !activePort.isOpen) {
      reject(new Error("Arduino serial connection is unavailable."));
      return;
    }
    if (pendingResponse) {
      reject(new Error("An Arduino command is already awaiting a response."));
      return;
    }

    let timer: NodeJS.Timeout;
    const request: PendingResponse = {
      resolve: (line) => {
        clearTimeout(timer);
        if (pendingResponse === request) pendingResponse = null;
        resolve(line);
      },
      reject: (error) => {
        clearTimeout(timer);
        if (pendingResponse === request) pendingResponse = null;
        reject(error);
      },
    };
    pendingResponse = request;

    timer = setTimeout(() => {
      const error = new Error(`Arduino command timed out: ${command}`);
      request.reject(error);
      invalidateConnection(activePort, error);
    }, timeoutMs);

    activePort.write(`${command}\n`, (error) => {
      if (!error) return;
      request.reject(error);
      invalidateConnection(activePort, error);
    });
  });

const openAndHandshake = (): Promise<SerialPort | null> =>
  new Promise((resolve) => {
    const activePort = new SerialPort({
      path: DEFAULT_PORT,
      baudRate: SERIAL_BAUD_RATE,
      autoOpen: false,
    });
    let settled = false;
    const finish = (result: SerialPort | null): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    port = activePort;
    responseBuffer = "";

    activePort.on("data", (chunk: Buffer) => receiveData(activePort, chunk));
    activePort.on("error", (error: Error) => {
      logger.error("[Serial] Arduino serial error:", error);
      invalidateConnection(activePort, error);
      finish(null);
    });
    activePort.on("close", () => {
      if (port === activePort) {
        port = null;
        readyPort = null;
        responseBuffer = "";
        rejectPendingResponse(
          new Error("Arduino serial connection closed.")
        );
        logger.warn("[Serial] Arduino serial connection closed.");
        scheduleReconnect();
      }
      finish(null);
    });

    logger.info(`[Serial] Opening Arduino serial port ${DEFAULT_PORT}.`);
    activePort.open((error) => {
      if (error) {
        logger.error("[Serial] Failed to open Arduino serial port:", error);
        if (port === activePort) port = null;
        scheduleReconnect();
        finish(null);
        return;
      }

      logger.info(
        `[Serial] Port open; waiting ${STARTUP_GRACE_MS}ms for Arduino startup.`
      );
      setTimeout(() => {
        if (port !== activePort || !activePort.isOpen) {
          finish(null);
          return;
        }

        void exchange(activePort, "PING", RESPONSE_TIMEOUT_MS)
          .then((response) => {
            if (response !== "PONG") {
              throw new Error(`Unexpected Arduino PING response: ${response}`);
            }
            if (port !== activePort) {
              throw new Error("Arduino disconnected during PING.");
            }

            readyPort = activePort;
            reconnectAttempts = 0;
            clearReconnectTimer();
            logger.info("[Serial] Arduino is ready.");
            finish(activePort);
          })
          .catch((handshakeError: Error) => {
            logger.error("[Serial] Arduino PING handshake failed:", handshakeError);
            invalidateConnection(activePort, handshakeError);
            finish(null);
          });
      }, STARTUP_GRACE_MS);
    });
  });

export const initializeSerialPort = async (): Promise<SerialPort | null> => {
  if (isHardwareDisabled()) {
    logger.info("[Serial] Hardware disabled by Development configuration.");
    return null;
  }
  if (readyPort?.isOpen) return readyPort;
  if (opening) return opening;

  opening = openAndHandshake();
  try {
    return await opening;
  } finally {
    opening = null;
  }
};

export const sendArduinoCommand = (
  command: string,
  timeoutMs = RESPONSE_TIMEOUT_MS
): Promise<string> => {
  const result = commandQueue.then(() => {
    const activePort = readyPort;
    if (!activePort?.isOpen) {
      throw new Error("Arduino is unavailable; serial connection is not ready.");
    }
    return exchange(activePort, command, timeoutMs);
  });

  commandQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

export const closeSerialPort = async (): Promise<void> => {
  clearReconnectTimer();
  reconnectAttempts = 0;
  const activePort = port;
  port = null;
  readyPort = null;
  responseBuffer = "";
  rejectPendingResponse(new Error("Arduino serial connection is closing."));
  if (!activePort?.isOpen) return;

  await new Promise<void>((resolve, reject) => {
    activePort.close((error) => (error ? reject(error) : resolve()));
  });
};
