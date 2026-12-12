# Alvaro Local

Combined Local backend and frontend. Express serves the Vite-built React app
and handles the API, Socket.IO connection, database, printer, and Arduino serial
connection from one Node.js process. Shared types and utilities are referenced
from the repository's `../shared` directory; they are not duplicated here.

## Requirements

- Node.js 22.12 or newer
- PostgreSQL
- Arduino connected over USB for relay control

## Configure and run

1. Copy `.env.example` to `.env` and set the database connection and required
   Local authentication secrets. On Windows, set `WINDOWS_PRINTER_NAME` to the
   exact printer queue name shown by `Get-Printer`; the default is
   `EPSON TM-T82 Receipt`.
2. Install dependencies. On macOS/Linux, run `CXXFLAGS=-std=c++20 npm install`.
   On Windows, install the Visual Studio C++ Build Tools first, then run
   `npm install` in PowerShell.
3. Apply the database migrations with `npm run migrate:deploy`.
4. Build both the frontend and backend with `npm run build`.
5. Start the Local application with `npm start`.
6. Open `http://127.0.0.1:4000`.

For development, `npm run dev` starts the Vite development server and Local
backend together. Open `http://127.0.0.1:5173`; Vite proxies API and Socket.IO
requests to the backend port configured by `SERVER_PORT` (4000 by default).
Production serves the same React UI and backend from `http://127.0.0.1:4000`.

## Install as a PWA

Open the production URL in a supported browser and use its **Install app**
action. The app is served from localhost, so its service worker is available
without configuring HTTPS. The PWA installs the frontend shell; it does not
bundle Node.js. The Local Node process must remain running for API, database,
and Arduino functions.
