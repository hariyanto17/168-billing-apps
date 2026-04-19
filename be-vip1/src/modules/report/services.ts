import cron from "node-cron";
import { prisma } from "../../utils/prisma";
import { sendWhatsAppMessage, isWhatsAppReady } from "../whatsapp/services";
import { logger } from "../../utils/logger";

// Owner phone numbers from environment (up to 4 recipients)
const OWNER_PHONE_1 = process.env.OWNER_PHONE_1 || "";
const OWNER_PHONE_2 = process.env.OWNER_PHONE_2 || "";
const OWNER_PHONE_3 = process.env.OWNER_PHONE_3 || "";
const OWNER_PHONE_4 = process.env.OWNER_PHONE_4 || "";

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
    // Use same logic as frontend FinanceComponent
    // Business day starts at 05:00 WITA (21:00 UTC previous day)
    // Business day ends at 04:59 WITA (20:59 UTC same day)
    const startUTC = new Date(businessDate);
    startUTC.setUTCDate(startUTC.getUTCDate() - 1);
    startUTC.setUTCHours(21, 0, 0, 0); // 21:00 UTC = 05:00 WITA

    const endUTC = new Date(businessDate);
    endUTC.setUTCHours(20, 59, 59, 999); // 20:59 UTC = 04:59 WITA

    return { startUTC, endUTC };
};

/**
 * Get statistics for a specific location
 */
const getLocationStats = async (location: LocationType, startUTC: Date, endUTC: Date): Promise<LocationStats> => {
    // Get transactions within the date range using createdAt
    // (same as frontend which uses endTime for date grouping)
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
    });

    let totalRevenue = 0;
    let cashPayments = 0;
    let qrisPayments = 0;
    let pendingPayments = 0;
    let totalDurationSeconds = 0;

    for (const tx of transactions) {
        // Use Transaction.paymentType and Transaction.totalAmount (like frontend)
        if (tx.paymentType === "tunai") {
            cashPayments += tx.totalAmount;
        } else if (tx.paymentType === "qris") {
            qrisPayments += tx.totalAmount;
        } else if (tx.paymentType === "bb") {
            pendingPayments += tx.totalAmount;
        }

        // Total revenue = all transactions
        totalRevenue += tx.totalAmount;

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
            // Use endTime for hour calculation (same as frontend FinanceComponent)
            const endTime = tx.endTime instanceof Date ? new Date(tx.endTime) : new Date(tx.endTime);
            
            // Business day adjustment: if hour < 4 (before 4 AM WITA), use previous day
            // But we still count the transaction in current business day
            let endTimeWitaHour = getWitaHour(endTime);
            
            // For peak hours, adjust hour to previous day if it's after midnight but before 4 AM
            // e.g., 02:00 WITA should be counted as 26:00 (next day 02:00) for proper sorting
            // But for display purposes, show as is
            hourCounts[endTimeWitaHour] = (hourCounts[endTimeWitaHour] || 0) + 1;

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
    let message = `📊 *LAPORAN HARIAN 168 BILLIARD*\n\n`;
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

    const ownerPhones = [OWNER_PHONE_1, OWNER_PHONE_2, OWNER_PHONE_3, OWNER_PHONE_4].filter((phone) => phone.trim() !== "");

    if (ownerPhones.length === 0) {
        logger.warn("No owner phone numbers configured, skipping daily report");
        return;
    }

    try {
        const now = new Date();
        const currentHourWita = getWitaHour(now);

        logger.info(`Current time: UTC ${now.toISOString()} | WITA ${currentHourWita}:00`);

        // Always get YESTERDAY's data (business day ended at 4 AM)
        // Business hours: 10:00 - 04:00 (next day) WITA
        const businessDate = new Date(now);
        businessDate.setDate(businessDate.getDate() - 1);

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
