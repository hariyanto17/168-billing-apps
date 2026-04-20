import { AppError } from "../../utils/errorHandler";
import type { CafeOrderData } from "./validation";

const PRINTER_API_URL = process.env.PRINTER_API_URL || 'http://192.168.1.57:3002';

export const printOrderToPrinter = async (orderData: CafeOrderData) => {
    try {
        const response = await fetch(`${PRINTER_API_URL}/api/print/cafe`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(orderData),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new AppError(
                'SERVICE_UNAVAILABLE',
                `Printer API error: ${response.status} - ${JSON.stringify(errorData)}`
            );
        }

        const data = await response.json();

        return {
            success: true,
            data,
        };
    } catch (error: any) {
        if (error instanceof AppError) {
            throw error;
        }
        throw new AppError(
            'INTERNAL_SERVER_ERROR',
            `Error saat mengirim ke printer: ${error.message}`
        );
    }
};

export const printTest = async () => {
    try {
        const response = await fetch(`${PRINTER_API_URL}/api/print/test`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
        });

        if (!response.ok) {
            throw new AppError(
                'SERVICE_UNAVAILABLE',
                `Printer API test failed: ${response.status}`
            );
        }

        return await response.json();
    } catch (error: any) {
        if (error instanceof AppError) {
            throw error;
        }
        throw new AppError(
            'SERVICE_UNAVAILABLE',
            `Printer API test failed: ${error.message}`
        );
    }
};
