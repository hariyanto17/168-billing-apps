import { Router } from "express";
import { getSerialPort } from "../config/serial";
import { getRelayState } from "../services/relayState";
import { RELAY_COUNT } from "../config/constants";

const router = Router();

/**
 * Health check endpoint untuk monitoring
 * GET /api/health
 */
router.get("/health", (req, res) => {
    const port = getSerialPort();
    const relayState = getRelayState();

    // Check serial port status
    const serialPortStatus = port && port.isOpen ? "connected" : "disconnected";

    // Count active relays
    let activeRelays = 0;
    let relaysWithTimer = 0;
    const relayStatus: Record<number, any> = {};

    for (let i = 1; i <= RELAY_COUNT; i++) {
        const relay = relayState[i];
        if (relay) {
            if (relay.on) activeRelays++;
            if (relay.timer) relaysWithTimer++;

            relayStatus[i] = {
                on: relay.on,
                hasTimer: relay.timer !== null,
                hasEndTime: relay.endTime !== null,
                startTime: relay.startTime,
                endTime: relay.endTime,
            };
        }
    }

    const isHealthy = serialPortStatus === "connected";

    res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? "healthy" : "unhealthy",
        timestamp: new Date().toISOString(),
        services: {
            serialPort: {
                status: serialPortStatus,
                isOpen: port?.isOpen || false,
            },
            relays: {
                total: RELAY_COUNT,
                active: activeRelays,
                withTimer: relaysWithTimer,
            },
        },
        relayDetails: relayStatus,
    });
});

/**
 * Relay status endpoint
 * GET /api/health/relays
 */
router.get("/health/relays", (req, res) => {
    const relayState = getRelayState();
    const relays: Record<number, any> = {};

    for (let i = 1; i <= RELAY_COUNT; i++) {
        const relay = relayState[i];
        if (relay) {

            const now = Date.now();
            let endTimeMs = relay.endTime instanceof Date ? relay.endTime.getTime() : relay.endTime;
            const remainingTime = endTimeMs ? Math.max(0, endTimeMs - now) : 0;

            relays[i] = {
                on: relay.on,
                startTime: relay.startTime,
                endTime: relay.endTime,
                remainingSeconds: Math.round(remainingTime / 1000),
                hasTimer: relay.timer !== null,
            };
        }
    }

    res.json({
        timestamp: new Date().toISOString(),
        relays,
    });
});

/**
 * Serial port status endpoint
 * GET /api/health/serial
 */
router.get("/health/serial", (req, res) => {
    const port = getSerialPort();

    res.json({
        timestamp: new Date().toISOString(),
        serialPort: {
            isOpen: port?.isOpen || false,
            path: port?.path || null,
            baudRate: port?.baudRate || null,
            status: port && port.isOpen ? "connected" : "disconnected",
        },
    });
});

export default router;
