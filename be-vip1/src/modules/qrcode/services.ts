import { prisma } from '../../utils/prisma';
import { QR_BASE_URL } from '../../config/constants';
import QRCode from 'qrcode';
const { Jimp } = require('jimp');
import path from 'path';
import fs from 'fs';

const LOGO_PATH = path.join(process.cwd(), 'public/icon-192x192.png');
const OUTPUT_DIR = path.join(process.cwd(), 'public/qrcodes');

interface QrCodeResult {
    tableId: string;
    tableName: string;
    url: string;
    imageUrl: string;
}

export const generateAllQrCodes = async (): Promise<QrCodeResult[]> => {
    // Ensure output directory exists
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // Get all tables from database
    const tables = await prisma.tables.findMany({
        orderBy: { name: 'asc' },
    });

    // Read logo
    const logo = await Jimp.read(LOGO_PATH);

    const results: QrCodeResult[] = [];

    for (const table of tables) {
        const url = QR_BASE_URL + table.id;

        // Generate QR code
        const qrBuffer = await QRCode.toBuffer(url, {
            errorCorrectionLevel: 'H',
            width: 500,
            margin: 2,
        });

        const qrImage = await Jimp.read(qrBuffer);

        // Resize logo (35%)
        const qrSize = qrImage.bitmap.width;
        const logoSize = Math.floor(qrSize * 0.35);

        const resizedLogo = logo.clone().resize({ w: logoSize, h: logoSize });

        const x = (qrSize - logoSize) / 2;
        const y = (qrSize - logoSize) / 2;

        qrImage.composite(resizedLogo, x, y);

        // Save with table name
        const sanitizedName = table.name.replace(/[^a-zA-Z0-9-_]/g, '_');
        const outputPath = path.join(OUTPUT_DIR, `qr_${sanitizedName}.png`);
        await qrImage.write(outputPath);

        // relative path for imageUrl
        const imageUrl = `/qrcodes/qr_${sanitizedName}.png`;

        results.push({
            tableId: table.id,
            tableName: table.name,
            url,
            imageUrl,
        });

        console.log('Generated:', outputPath);
    }

    return results;
};

export const generateQrCodeByTableId = async (tableId: string): Promise<QrCodeResult | null> => {
    // Ensure output directory exists
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // Get table from database
    const table = await prisma.tables.findUnique({
        where: { id: tableId },
    });

    if (!table) {
        return null;
    }

    const url = QR_BASE_URL + table.id;

    // Generate QR code
    const qrBuffer = await QRCode.toBuffer(url, {
        errorCorrectionLevel: 'H',
        width: 500,
        margin: 2,
    });

    const qrImage = await Jimp.read(qrBuffer);

    // Read logo
    const logo = await Jimp.read(LOGO_PATH);

    // Resize logo (35%)
    const qrSize = qrImage.bitmap.width;
    const logoSize = Math.floor(qrSize * 0.35);

    const resizedLogo = logo.clone().resize({ w: logoSize, h: logoSize });

    const x = (qrSize - logoSize) / 2;
    const y = (qrSize - logoSize) / 2;

    qrImage.composite(resizedLogo, x, y);

    // Save with table name
    const sanitizedName = table.name.replace(/[^a-zA-Z0-9-_]/g, '_');
    const outputPath = path.join(OUTPUT_DIR, `qr_${sanitizedName}.png`);
    await qrImage.write(outputPath);

    // relative path for imageUrl
    const imageUrl = `/qrcodes/qr_${sanitizedName}.png`;

    console.log('Generated:', outputPath);

    return {
        tableId: table.id,
        tableName: table.name,
        url,
        imageUrl,
    };
};