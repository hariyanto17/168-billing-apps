import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import os from "os";

import { SERVER_PORT } from "./config/constants";
import { errorHander } from "./utils/errorHandler";

import userRouter from "./modules/user/router";
import authRouter from "./modules/auth/router";
import suggestionRouter from "./modules/suggestion/router";
import productCategoryRouter from "./modules/productCategory/router";
import productRouter from "./modules/product/router";
import productOrderRouter from "./modules/productOrder/router";
import kitchenRouter from "./modules/kitchen/router";
import { initializeSocket } from "./utils/socket";
import printerRouter from "./modules/printer/router";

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

app.use(express.static("public"));

app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/suggestions", suggestionRouter);
app.use("/api/product-categories", productCategoryRouter);
app.use("/api/products", productRouter);
app.use("/api/product-orders", productOrderRouter);
app.use("/api/kitchens", kitchenRouter);
app.use("/api/printer", printerRouter);

app.use(errorHander);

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

  console.log(`🚀 Server Cafe is running on:`);
  console.log(`   Local:   http://localhost:${SERVER_PORT}`);
  console.log(`   Network: http://${localIP}:${SERVER_PORT}`);
});