import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import os from "os";
import { SERVER_PORT } from "./config/constants";

import relaysControleRouter from "./controllers/relay";
import transactionRouter from "./modules/transaction/router";
import { reservationRouter } from "./modules/reservations";
import { initializeSerialPort } from "./config/serial";

const app = express();
app.use(cors());
dotenv.config();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initializeSerialPort();

app.use("/", relaysControleRouter);
app.use("/transaction", transactionRouter);
app.use("/api/reservations", reservationRouter);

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

  console.log(`🚀 Server running on:`);
  console.log(`   Local:   http://localhost:${SERVER_PORT}`);
  console.log(`   Network: http://${localIP}:${SERVER_PORT}`);
});
