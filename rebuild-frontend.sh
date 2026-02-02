#!/bin/bash

# Script untuk rebuild dan restart frontend
# Digunakan setelah mengubah .env

echo "🔨 Building frontend..."
cd /home/cashier/Documents/168-billing-apps/frontend
yarn build

if [ $? -eq 0 ]; then
    echo "✅ Build successful!"
    echo "🔄 Restarting PM2..."
    pm2 restart billiard-fe
    echo "✅ Done! Frontend has been rebuilt and restarted."
else
    echo "❌ Build failed!"
    exit 1
fi
