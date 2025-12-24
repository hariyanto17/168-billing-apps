#!/bin/bash

# Script untuk menjalankan PWA mode Kiosk otomatis
# Pastikan memberikan permission execute: chmod +x kiosk.sh

export DISPLAY=:0

# Tunggu sebentar agar server backend/frontend siap (15 detik)
# Sesuaikan waktu ini jika komputer lambat booting
sleep 1

# Jalankan Chrome/Chromium ke alamat lokal
# Flag --kiosk membuat full screen tanpa tombol close/address bar
# Flag --app membuat tampilan seperti aplikasi native
# Ganti 'google-chrome' dengan 'chromium-browser' jika Anda menggunakan Chromium
google-chrome --app-id=hbblfifohofgngfbjbiimbbcimepbdcb --start-maximized --no-first-run --no-default-browser-check --password-store=basic