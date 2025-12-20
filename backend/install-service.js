import { Service } from "node-windows";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Konfigurasi Service Windows
const svc = new Service({
  name: "BilliardRelayAPI",
  description: "API Server untuk kontrol relay billiard",
  script: path.join(__dirname, "src", "app.js"),
});

// Listen event 'install'
svc.on("install", function () {
  svc.start();
  console.log("Service installed successfully!");
  console.log("Service akan berjalan otomatis saat Windows dinyalakan.");
});

// Install service
svc.install();
