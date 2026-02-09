import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import os from "os";
import { SERVER_PORT } from "./config/constants";

import transactionRouter from "./modules/transaction/router";
import { reservationRouter } from "./modules/reservations";
import relayRouter from "./modules/relay/router";
import { tableRouter } from "./modules/table";
import { promoRouter } from "./modules/promo";
import { userRouter } from "./modules/user";
import authRouter from "./modules/auth/router";
import { initializeSerialPort } from "./config/serial";

const app = express();
app.use(cors());
dotenv.config();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initializeSerialPort();

app.use("/api/auth", authRouter);
app.use("/api/relay", relayRouter);
app.use("/api/tables", tableRouter);
app.use("/api/promos", promoRouter);
app.use("/api/users", userRouter);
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
