import { Client, LocalAuth, MessageMedia } from "whatsapp-web.js";
import qrcode from "qrcode-terminal";
import path from "path";
import fs from "fs";
import { logger } from "../../utils/logger";

let client: Client | null = null;
let isReady = false;
let qrCodeCallback: ((qr: string) => void) | null = null;

export const WA_SESSION_PATH = process.env.WA_SESSION_PATH || path.join(__dirname, "../../../.wwebjs_auth");

export const initializeWhatsApp = (onQRCode?: (qr: string) => void): Promise<Client> => {
    return new Promise((resolve, reject) => {
        if (client && isReady) {
            logger.info("WhatsApp client already initialized");
            resolve(client);
            return;
        }

        // Ensure session directory exists
        if (!fs.existsSync(WA_SESSION_PATH)) {
            fs.mkdirSync(WA_SESSION_PATH, { recursive: true });
        }

        client = new Client({
            authStrategy: new LocalAuth({
                dataPath: WA_SESSION_PATH,
            }),
            puppeteer: {
                headless: true,
                args: [
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-accelerated-2d-canvas",
                    "--no-first-run",
                    "--no-zygote",
                    "--disable-gpu",
                ],
                protocolTimeout: 60000, // 60 seconds timeout for WhatsApp web connection
            },
        });

        if (onQRCode) {
            qrCodeCallback = onQRCode;
        }

        client.on("qr", (qr) => {
            logger.info("WhatsApp QR Code received, scan with your phone");
            qrcode.generate(qr, { small: true });
            if (qrCodeCallback) {
                qrCodeCallback(qr);
            }
        });

        client.on("ready", () => {
            logger.info("WhatsApp client is ready!");
            isReady = true;
            resolve(client as Client);
        });

        client.on("authenticated", () => {
            logger.info("WhatsApp authentication successful");
        });

        client.on("auth_failure", (msg) => {
            logger.error("WhatsApp authentication failure:", msg);
            isReady = false;
        });

        client.on("disconnected", (reason) => {
            logger.info("WhatsApp disconnected:", reason);
            isReady = false;
        });

        client.on("message", (message) => {
            logger.debug("WhatsApp message received:", message.body);
        });

        logger.info("Initializing WhatsApp client...");
        client.initialize().catch((err) => {
            logger.error("Failed to initialize WhatsApp:", err);
            reject(err);
        });
    });
};

export const getWhatsAppClient = (): Client | null => {
    return client;
};

export const isWhatsAppReady = (): boolean => {
    return isReady && client !== null;
};

export const sendWhatsAppMessage = async (phoneNumber: string, message: string): Promise<boolean> => {
    if (!client || !isReady) {
        logger.error("WhatsApp client is not ready");
        return false;
    }

    try {
        // Format phone number (remove + and ensure proper format)
        const formattedNumber = phoneNumber.replace(/[+\s]/g, "") + "@c.us";

        await client.sendMessage(formattedNumber, message);
        logger.info(`WhatsApp message sent to ${phoneNumber}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send WhatsApp message to ${phoneNumber}:`, error);
        return false;
    }
};

export const sendWhatsAppMedia = async (
    phoneNumber: string,
    media: MessageMedia,
    caption?: string
): Promise<boolean> => {
    if (!client || !isReady) {
        logger.error("WhatsApp client is not ready");
        return false;
    }

    try {
        const formattedNumber = phoneNumber.replace(/[+\s]/g, "") + "@c.us";
        await client.sendMessage(formattedNumber, media, { caption });
        logger.info(`WhatsApp media sent to ${phoneNumber}`);
        return true;
    } catch (error) {
        logger.error(`Failed to send WhatsApp media to ${phoneNumber}:`, error);
        return false;
    }
};

export const disconnectWhatsApp = async (): Promise<void> => {
    if (client) {
        await client.destroy();
        client = null;
        isReady = false;
        logger.info("WhatsApp client disconnected");
    }
};

// Module-level service functions
export const getWhatsAppStatusService = () => {
    return isWhatsAppReady();
};

export const sendWhatsAppMessageService = async (phone: string, message: string) => {
    if (!isWhatsAppReady()) {
        throw new Error("WhatsApp client is not ready");
    }

    const success = await sendWhatsAppMessage(phone, message);
    if (!success) {
        throw new Error("Failed to send message");
    }
    return { success: true };
};
