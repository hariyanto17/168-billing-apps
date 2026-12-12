import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const clientSource = fileURLToPath(new URL("./client/src", import.meta.url));
const sharedTypes = fileURLToPath(new URL("../shared/types", import.meta.url));
const sharedUtils = fileURLToPath(new URL("../shared/utils", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendTarget = `http://127.0.0.1:${env.SERVER_PORT || "4000"}`;

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        manifest: {
          name: "Alvaro Billiard",
          short_name: "Alvaro Billiard",
          description: "Aplikasi Manajemen Karyawan dan Keuangan",
          lang: "id",
          theme_color: "#8B5CF6",
          background_color: "#111827",
          display: "standalone",
          scope: "/",
          start_url: "/",
          orientation: "any",
          icons: [
            {
              src: "/icon-192x192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "/icon-512x512.png",
              sizes: "512x512",
              type: "image/png",
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: [
        { find: "@", replacement: clientSource },
        { find: "@shared-types", replacement: sharedTypes },
        { find: "@shared-utils", replacement: sharedUtils },
        { find: "next/link", replacement: `${clientSource}/compat/nextLink.tsx` },
        { find: "next/image", replacement: `${clientSource}/compat/nextImage.tsx` },
        {
          find: "next/navigation",
          replacement: `${clientSource}/compat/nextNavigation.ts`,
        },
      ],
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/socket.io": {
          target: backendTarget,
          ws: true,
        },
      },
    },
    build: {
      outDir: "dist/client",
      emptyOutDir: true,
    },
  };
});
