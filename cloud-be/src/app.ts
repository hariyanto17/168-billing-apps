import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import { SERVER_HOST, SERVER_PORT } from "./config/constants";
import authRoutes from "./routes/authRoutes";
import syncRoutes from "./routes/syncRoutes";
import productRoutes from "./routes/productRoutes";
import { initializeDatabase } from "./db/initializeDatabase";
import { validateAuthConfig } from "./services/authService";

dotenv.config();

const app = express();
const cloudFrontendOrigin =
  process.env.CLOUD_FE_ORIGIN || "http://localhost:3030";
app.use(
  cors({
    origin: cloudFrontendOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

const httpServer = createServer(app);

(async () => {
  console.log("\n=== Starting Cloud Server Initialization ===\n");

  validateAuthConfig();
  await initializeDatabase();

  app.use("/api", authRoutes);
  app.use("/api", syncRoutes);
  app.use("/api", productRoutes);

  httpServer.listen(Number(SERVER_PORT), SERVER_HOST, () => {
    console.log(
      `\nCloud backend is running on http://${SERVER_HOST}:${SERVER_PORT}\n`
    );
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
})().catch((error: unknown) => {
  console.error(
    `[Startup] Cloud application startup failed (${error instanceof Error ? error.message : "unknown error"}).`
  );
  process.exit(1);
});
