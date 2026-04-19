import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import os from "os";


import { SERVER_PORT } from "./config/constants";
import { errorHander } from "./utils/errorHandler";
import { initializeSerialPort } from "./config/serial";
import { startTransactionCleanupCron } from "./utils/transactionCleanupCron";
import { initializeWhatsApp } from "./modules/whatsapp/services";
import { startDailyReportCron } from "./modules/report/services";

import transactionRouter from "./modules/transaction/router";
import reservationRouter from "./modules/reservations/router";
import relayRouter from "./modules/relay/router";
import tableRouter from "./modules/table/router";
import promoRouter from "./modules/promo/router";
import userRouter from "./modules/user/router";
import authRouter from "./modules/auth/router";
import suggestionRouter from "./modules/suggestion/router";
import tablePriceRouter from "./modules/tablePrice/router";
import pricingTierRouter from "./modules/pricingTier/routes";
import whatsappRouter from "./modules/whatsapp/router";
import reportRouter from "./modules/report/router";
import productCategoryRouter from "./modules/productCategory/router";
import productRouter from "./modules/product/router";
import productOrderRouter from "./modules/productOrder/router";
import qrcodeRouter from "./modules/qrcode/router";
import kitchenRouter from "./modules/kitchen/router";
import { initializeSocket } from "./utils/socket";


const app = express();
const httpServer = createServer(app);
app.use(cors({
  origin: [
    "https://168-billing-apps.vercel.app",
    "https://api.168billiard.online",
    "http://192.168.1.13:3000",
    "http://192.168.1.57:3000",
    "http://192.168.1.57:5000",
    "http://192.168.1.39:3000",

    /^http:\/\/localhost:\d+$/,
  ],
  credentials: true,
}));
dotenv.config();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from public folder
app.use(express.static("public"));

initializeSerialPort();

// Start the cron job for transaction cleanup
startTransactionCleanupCron();

// Initialize WhatsApp client
initializeWhatsApp((qr) => {
  console.log("\n📱 WhatsApp QR Code - Scan with your phone:");
}).then(() => {
  console.log("✅ WhatsApp client initialized");
  // Start daily report cron after WhatsApp is ready
  startDailyReportCron();
}).catch((err) => {
  console.error("❌ Failed to initialize WhatsApp:", err);
});

app.use("/api/auth", authRouter);
app.use("/api/relay", relayRouter);
app.use("/api/tables", tableRouter);
app.use("/api/promos", promoRouter);
app.use("/api/users", userRouter);
app.use("/api/suggestions", suggestionRouter);
app.use("/api/pricing-tiers", pricingTierRouter);
app.use("/api/transaction", transactionRouter);
app.use("/api/reservations", reservationRouter);
app.use("/api/table-prices", tablePriceRouter);
app.use("/api/whatsapp", whatsappRouter);
app.use("/api/report", reportRouter);
app.use("/api/product-categories", productCategoryRouter);
app.use("/api/products", productRouter);
app.use("/api/product-orders", productOrderRouter);
app.use("/api/qrcode", qrcodeRouter);
app.use("/api/kitchens", kitchenRouter);

app.use(errorHander);

// Initialize Socket.io
initializeSocket(httpServer);

httpServer.listen(SERVER_PORT, () => {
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

  console.log(`🚀 Server VIP-1 is running on:`);
  console.log(`   Local:   http://localhost:${SERVER_PORT}`);
  console.log(`   Network: http://${localIP}:${SERVER_PORT}`);
});
