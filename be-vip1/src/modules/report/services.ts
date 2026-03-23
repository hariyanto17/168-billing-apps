import cron from "node-cron";
import { prisma } from "../../utils/prisma";
import { sendWhatsAppMessage, isWhatsAppReady } from "../whatsapp/services";
import { logger } from "../../utils/logger";

// Owner phone numbers from environment
const OWNER_PHONE_1 = process.env.OWNER_PHONE_1 || "";
const OWNER_PHONE_2 = process.env.OWNER_PHONE_2 || "";

// Report time (default: 21:00 WITA / 20:00 GMT+8)
const REPORT_HOUR = Number(process.env.DAILY_REPORT_HOUR) || 21;
const REPORT_MINUTE = Number(process.env.DAILY_REPORT_MINUTE) || 0;

// Business hours: 10 AM to 4 AM (next day) - WITA (UTC+8)
const BUSINESS_START_HOUR_WITA = 10;
const BUSINESS_END_HOUR_WITA = 4;

// WITA offset in hours
const WITA_OFFSET_HOURS = 8;

// Location types
export type LocationType = "vip1" | "vip2" | "ps";

export interface LocationStats {
    location: LocationType;
    totalTransactions: number;
    totalRevenue: number;
    cashPayments: number;
    qrisPayments: number;
    pendingPayments: number;
    totalDurationMinutes: number;
}

export interface DailyReportData {
    date: string;
    locations: LocationStats[];
    totalRevenue: number;
    peakHours: { hour: number; count: number }[];
    topTables: { tableName: string; location: string; count: number }[];
}

const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0,
    }).format(amount);
};

const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}j ${minutes}m`;
};

/**
 * Get current hour in WITA timezone from a UTC date
 */
const getWitaHour = (utcDate: Date): number => {
    const witaHour = (utcDate.getUTCHours() + WITA_OFFSET_HOURS) % 24;
    return witaHour;
};

/**
 * Convert WITA hour to UTC hour
 */
const witaHourToUtc = (witaHour: number, isNextDay: boolean): number => {
    if (witaHour >= WITA_OFFSET_HOURS) {
        return witaHour - WITA_OFFSET_HOURS;
    } else {
        return isNextDay ? witaHour + 24 - WITA_OFFSET_HOURS : witaHour + 16;
    }
};

/**
 * Get the UTC date range for a business date in WITA
 */
const getBusinessDateUTC = (businessDate: Date): { startUTC: Date; endUTC: Date } => {
    const startUTC = new Date(businessDate);
    startUTC.setUTCHours(witaHourToUtc(BUSINESS_START_HOUR_WITA, false), 0, 0, 0);

    const endUTC = new Date(businessDate);
    endUTC.setDate(endUTC.getDate() + 1);
    endUTC.setUTCHours(witaHourToUtc(BUSINESS_END_HOUR_WITA, true), 0, 0, 0);

    return { startUTC, endUTC };
};

/**
 * Get statistics for a specific location
 */
const getLocationStats = async (location: LocationType, startUTC: Date, endUTC: Date): Promise<LocationStats> => {
    const transactions = await prisma.transaction.findMany({
        where: {
            location: location,
            createdAt: {
                gte: startUTC,
                lte: endUTC,
            },
        },
        include: {
            table: true,
            payments: true,
        },
        orderBy: {
            createdAt: "asc",
        },
    });

    let totalRevenue = 0;
    let cashPayments = 0;
    let qrisPayments = 0;
    let pendingPayments = 0;
    let totalDurationSeconds = 0;

    for (const tx of transactions) {
        const payments = await prisma.payment.findMany({
            where: { transactionId: tx.id },
        });

        const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
        totalRevenue += paidAmount;

        for (const payment of payments) {
            if (payment.paymentType === "tunai") {
                cashPayments += payment.amount;
            } else if (payment.paymentType === "qris") {
                qrisPayments += payment.amount;
            }
        }

        const remaining = tx.totalAmount - paidAmount;
        if (remaining > 0) {
            pendingPayments += remaining;
        }

        totalDurationSeconds += tx.durationSeconds;
    }

    return {
        location,
        totalTransactions: transactions.length,
        totalRevenue,
        cashPayments,
        qrisPayments,
        pendingPayments,
        totalDurationMinutes: Math.floor(totalDurationSeconds / 60),
    };
};

export const getReportData = async (businessDate: Date): Promise<DailyReportData> => {
    const { startUTC, endUTC } = getBusinessDateUTC(businessDate);

    logger.info(`Fetching transactions from ${startUTC.toISOString()} to ${endUTC.toISOString()} (UTC)`);

    const locations: LocationType[] = ["vip1", "vip2", "ps"];
    const locationStats: LocationStats[] = [];

    let hourCounts: { [key: number]: number } = {};
    let tableCounts: { [key: string]: { count: number; location: string } } = {};

    for (const loc of locations) {
        const stats = await getLocationStats(loc, startUTC, endUTC);
        locationStats.push(stats);

        const transactions = await prisma.transaction.findMany({
            where: {
                location: loc,
                createdAt: {
                    gte: startUTC,
                    lte: endUTC,
                },
            },
            include: {
                table: true,
            },
        });

        for (const tx of transactions) {
            const hour = getWitaHour(new Date(tx.createdAt));
            hourCounts[hour] = (hourCounts[hour] || 0) + 1;

            const tableKey = `${tx.table.name} (${loc})`;
            tableCounts[tableKey] = {
                count: (tableCounts[tableKey]?.count || 0) + 1,
                location: loc,
            };
        }
    }

    const totalRevenue = locationStats.reduce((sum, stat) => sum + stat.totalRevenue, 0);

    const peakHours = Object.entries(hourCounts)
        .map(([hour, count]) => ({ hour: Number(hour), count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

    const topTables = Object.entries(tableCounts)
        .map(([tableName, data]) => ({
            tableName: tableName.split(" (")[0],
            location: data.location,
            count: data.count
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    const formattedDate = businessDate.toLocaleDateString("id-ID", {
        timeZone: "Asia/Makassar",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
    });

    return {
        date: formattedDate,
        locations: locationStats,
        totalRevenue,
        peakHours,
        topTables,
    };
};

export const formatReportMessage = (data: DailyReportData): string => {
    let message = `📊 *LAPORAN HARIAN*\n\n`;
    message += `📅 ${data.date}\n`;
    message += `🕐 Jam operasional: 10:00 - 04:00 WITA\n\n`;
    message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    message += `💰 *PENDAPATAN PER LOKASI*\n\n`;

    for (const stat of data.locations) {
        const locationLabel = stat.location.toUpperCase();
        message += `🎯 *${locationLabel}*\n`;
        message += `   Total    : ${formatCurrency(stat.totalRevenue)}\n`;
        message += `   Tunai    : ${formatCurrency(stat.cashPayments)}\n`;
        message += `   QRIS     : ${formatCurrency(stat.qrisPayments)}\n`;
        message += `   Belum Bayar: ${formatCurrency(stat.pendingPayments)}\n`;
        message += `   Transaksi: ${stat.totalTransactions}x\n`;
        message += `   Durasi   : ${formatDuration(stat.totalDurationMinutes * 60)}\n\n`;
    }

    message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    message += `💵 *TOTAL PEMASUKAN*\n`;
    message += `   ${formatCurrency(data.totalRevenue)}\n\n`;

    if (data.peakHours.length > 0) {
        message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
        message += `⏰ *JAM SIBUK*\n`;
        for (const peak of data.peakHours) {
            const hourStr = peak.hour.toString().padStart(2, "0") + ":00";
            message += `   ${hourStr} - ${peak.count} transaksi\n`;
        }
        message += `\n`;
    }

    if (data.topTables.length > 0) {
        message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
        message += `🎱 *MEJA FAVORIT*\n`;
        for (const table of data.topTables) {
            message += `   ${table.tableName} (${table.location.toUpperCase()}) - ${table.count}x\n`;
        }
        message += `\n`;
    }

    message += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    message += `_Laporan dikirim otomatis_`;

    return message;
};

export const sendDailyReport = async (): Promise<void> => {
    if (!isWhatsAppReady()) {
        logger.warn("WhatsApp not ready, skipping daily report");
        return;
    }

    const ownerPhones = [OWNER_PHONE_1, OWNER_PHONE_2].filter((phone) => phone.trim() !== "");

    if (ownerPhones.length === 0) {
        logger.warn("No owner phone numbers configured, skipping daily report");
        return;
    }

    try {
        const now = new Date();
        const currentHourWita = getWitaHour(now);

        logger.info(`Current time: UTC ${now.toISOString()} | WITA ${currentHourWita}:00`);

        let businessDate: Date;

        // Business hours: 10:00 - 04:00 (next day) WITA
        // If current time is 10:00-23:59 WITA, we're in today's business day (but started yesterday at 10:00)
        // If current time is 00:00-04:00 WITA, we're still in yesterday's business day
        if (currentHourWita >= BUSINESS_START_HOUR_WITA) {
            // 10:00 - 23:59 WITA - business day is yesterday (started at 10:00 yesterday)
            businessDate = new Date(now);
            businessDate.setDate(businessDate.getDate() - 1);
        } else if (currentHourWita >= 0 && currentHourWita < BUSINESS_END_HOUR_WITA) {
            // 00:00 - 04:00 WITA - still in yesterday's business day
            businessDate = new Date(now);
            businessDate.setDate(businessDate.getDate() - 1);
        } else {
            // Fallback - should not reach here with current logic
            businessDate = new Date(now);
            businessDate.setDate(businessDate.getDate() - 1);
        }

        logger.info(`Generating daily report for business date: ${businessDate.toDateString()} (WITA)`);
        const reportData = await getReportData(businessDate);
        const message = formatReportMessage(reportData);

        for (const phone of ownerPhones) {
            const success = await sendWhatsAppMessage(phone, message);
            if (success) {
                logger.info(`Daily report sent to ${phone}`);
            } else {
                logger.error(`Failed to send daily report to ${phone}`);
            }
        }
    } catch (error) {
        logger.error("Error generating/sending daily report:", error);
    }
};

// Schedule: Daily at configured time
export const startDailyReportCron = (): void => {
    const cronExpression = `${REPORT_MINUTE} ${REPORT_HOUR} * * *`;

    logger.info(`Daily report cron scheduled at ${REPORT_HOUR}:${REPORT_MINUTE.toString().padStart(2, "0")} WITA`);
    logger.info(`Business hours: ${BUSINESS_START_HOUR_WITA}:00 - ${BUSINESS_END_HOUR_WITA}:00 WITA (next day)`);
    logger.info(`Cron expression: ${cronExpression}`);

    cron.schedule(cronExpression, async () => {
        logger.info("Running daily report cron job");
        await sendDailyReport();
    });
};
