import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import os from "os";

import { SERVER_PORT } from "./config/constants";
import { errorHander } from "./utils/errorHandler";
import { initializeSerialPort } from "./config/serial";

import relayRouter from "./modules/relay/router";

const app = express();
app.use(cors());
dotenv.config();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize serial port for relay control
initializeSerialPort();

// Relay routes only - PS backend only controls relays
app.use("/api/relay", relayRouter);

app.use(errorHander);

app.listen(SERVER_PORT, () => {
    const networkInterfaces = os.networkInterfaces();
    let localIP = "localhost";

    for (const interfaceName in networkInterfaces) {
        const addresses = networkInterfaces[interfaceName];
        if (addresses) {
            for (const address of addresses) {
                if (address.family === "IPv4" && !address.internal) {
                    localIP = address.address;
                    break;
                }
            }
        }
        if (localIP !== "localhost") break;
    }

    console.log(`🚀 Server PS (PlayStation) is running on:`);
    console.log(`   Local:   http://localhost:${SERVER_PORT}`);
    console.log(`   Network: http://${localIP}:${SERVER_PORT}`);
});
