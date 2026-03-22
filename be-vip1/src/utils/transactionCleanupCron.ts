import cron from "node-cron";
import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";

// Cron schedules
const FIX_SYSTEM_CASHIER_SCHEDULE = "*/10 * * * *"; // Every 10 minutes
const CLEANUP_SHORT_TRANSACTIONS_SCHEDULE = "*/10 * * * *"; // Every 10 minutes
const FIX_PS_PAYMENT_TYPE_SCHEDULE = "*/10 * * * *"; // Every 10 minutes
const CLEANUP_OFF_HOURS_TRANSACTIONS_SCHEDULE = "0 20 * * *"; // Every day at 4 AM Makassar (UTC+8) = 8 PM UTC previous day

// Duration threshold in seconds (10 minutes)
const DURATION_THRESHOLD_SECONDS = 600;

// Off-hours time range in UTC (Makassar UTC+8 converted to UTC)
// 02:30 AM Makassar = 18:30 UTC (previous day)
// 03:30 AM Makassar = 19:30 UTC (previous day)
const OFF_HOURS_START_UTC = { hour: 18, minute: 30 }; // 02:30 AM Makassar
const OFF_HOURS_END_UTC = { hour: 19, minute: 30 }; // 03:30 AM Makassar

/**
 * Fix transactions with cashierName = "system"
 * Looks for transactions in the same location with similar hour and different cashierName
 * and updates the system transaction's cashierName to match
 */
const fixSystemCashierTransactions = async (): Promise<void> => {
    try {
        logger.info("🔧 Starting fix for system cashier transactions...");

        // Find transactions with cashierName = "system" and duration < 10 minutes
        const systemTransactions = await prisma.transaction.findMany({
            where: {
                cashierName: "system"
            },
            select: {
                id: true,
                location: true,
                createdAt: true,
            },
        });

        if (systemTransactions.length === 0) {
            logger.info("✅ No system cashier transactions to fix.");
            return;
        }

        logger.info(`Found ${systemTransactions.length} system cashier transaction(s) to fix`);

        for (const sysTx of systemTransactions) {
            // Get the hour from the system transaction's createdAt
            const sysDate = new Date(sysTx.createdAt);
            const sysHour = sysDate.getHours();
            const sysDateStart = new Date(sysDate);
            sysDateStart.setMinutes(0, 0, 0);
            const sysDateEnd = new Date(sysDate);
            sysDateEnd.setMinutes(59, 59, 999);

            // Find transactions in the same location with different cashierName (not "system")
            // that were created in the same hour
            const matchingTransactions = await prisma.transaction.findMany({
                where: {
                    location: sysTx.location,
                    cashierName: {
                        not: "system",
                    },
                    createdAt: {
                        gte: sysDateStart,
                        lte: sysDateEnd,
                    },
                },
                select: {
                    id: true,
                    cashierName: true,
                    createdAt: true,
                },
                orderBy: {
                    createdAt: "asc",
                },
                take: 1,
            });

            if (matchingTransactions.length > 0) {
                const matchingTx = matchingTransactions[0];

                // Update the system transaction with the matching cashierName
                await prisma.transaction.update({
                    where: { id: sysTx.id },
                    data: {
                        cashierName: matchingTx.cashierName,
                        updatedAt: new Date(),
                    },
                });

                logger.info(
                    `✅ Fixed transaction ${sysTx.id}: changed cashierName from "system" to "${matchingTx.cashierName}" (location: ${sysTx.location}, hour: ${sysHour})`
                );
            } else {
                logger.warn(
                    `⚠️ No matching transaction found for system transaction ${sysTx.id} (location: ${sysTx.location}, hour: ${sysHour})`
                );
            }
        }
    } catch (error) {
        logger.error("❌ Error fixing system cashier transactions:", error);
    }
};

/**
 * Fix PS transactions with paymentType = "bb" (unpaid)
 * In PS location, all transactions should be paymentType = "tunai" (cash)
 */
const fixPsPaymentTypeTransactions = async (): Promise<void> => {
    try {
        logger.info("💵 Starting fix for PS payment type transactions...");

        // Find transactions in PS location with paymentType = "bb" (belum bayah/unpaid)
        const bbTransactions = await prisma.transaction.findMany({
            where: {
                location: "ps",
                paymentType: "bb",
            },
            select: {
                id: true,
                cashierName: true,
                customerName: true,
                paymentType: true,
                totalAmount: true,
                createdAt: true,
            },
        });

        if (bbTransactions.length === 0) {
            logger.info("✅ No PS transactions with paymentType 'bb' to fix.");
            return;
        }

        logger.info(`Found ${bbTransactions.length} PS transaction(s) with paymentType 'bb' to fix`);

        // Get the IDs to update
        const transactionIds = bbTransactions.map((t) => t.id);

        // Update all transactions to paymentType = "tunai"
        const updateResult = await prisma.transaction.updateMany({
            where: {
                id: {
                    in: transactionIds,
                },
            },
            data: {
                paymentType: "tunai",
                updatedAt: new Date(),
            },
        });

        logger.info(
            `✅ Fixed ${updateResult.count} PS transaction(s): changed paymentType from 'bb' to 'tunai'`
        );

        // Log details of fixed transactions
        bbTransactions.forEach((t) => {
            logger.info(
                `   - ID: ${t.id}, Cashier: ${t.cashierName}, Customer: ${t.customerName}, Amount: ${t.totalAmount}`
            );
        });
    } catch (error) {
        logger.error("❌ Error fixing PS payment type transactions:", error);
    }
};

/**
 * Clean up transactions with duration less than 10 minutes
 * This cron job runs every 10 minutes to find and delete transactions
 * where durationInSeconds is less than 10 minutes (600 seconds)
 */
const cleanupShortTransactions = async (): Promise<void> => {
    try {
        logger.info("🧹 Starting short transaction cleanup cron job...");

        // Find transactions with duration less than 10 minutes
        const shortDurationTransactions = await prisma.transaction.findMany({
            where: {
                durationSeconds: {
                    lt: DURATION_THRESHOLD_SECONDS,
                },
            },
            select: {
                id: true,
                cashierName: true,
                customerName: true,
                durationSeconds: true,
                totalAmount: true,
                location: true,
                createdAt: true,
            },
        });

        if (shortDurationTransactions.length === 0) {
            logger.info("✅ No transactions to clean up.");
            return;
        }

        logger.info(
            `Found ${shortDurationTransactions.length} transaction(s) with duration less than 10 minutes`
        );

        // Get the IDs to delete
        const transactionIds = shortDurationTransactions.map((t) => t.id);

        // Delete the transactions (this will also cascade delete related payments)
        const deleteResult = await prisma.transaction.deleteMany({
            where: {
                id: {
                    in: transactionIds,
                },
            },
        });

        logger.info(
            `🗑️ Deleted ${deleteResult.count} transaction(s): ${transactionIds.join(", ")}`
        );

        // Log details of deleted transactions
        shortDurationTransactions.forEach((t) => {
            logger.info(
                `   - ID: ${t.id}, Cashier: ${t.cashierName}, Customer: ${t.customerName}, Duration: ${t.durationSeconds}s, Amount: ${t.totalAmount}, Location: ${t.location}`
            );
        });
    } catch (error) {
        logger.error("❌ Error during transaction cleanup:", error);
    }
};

/**
 * Clean up transactions that start during off-hours (02:30 AM - 03:30 AM Makassar time)
 * Since database stores UTC:
 * - 02:30 AM UTC+8 = 18:30 UTC (previous day)
 * - 03:30 AM UTC+8 = 19:30 UTC (previous day)
 * This cron job runs every day at 4 AM UTC (12 PM Makassar)
 */
const cleanupOffHoursTransactions = async (): Promise<void> => {
    try {
        logger.info("🌙 Starting off-hours transaction cleanup cron job...");

        // Get today's date in UTC
        const now = new Date();

        // Calculate the start time (18:30 UTC - previous day)
        const startDate = new Date(now);
        startDate.setUTCHours(OFF_HOURS_START_UTC.hour, OFF_HOURS_START_UTC.minute, 0, 0);

        // If current time is before 18:30 UTC, we need to look at the previous day
        if (now.getTime() < startDate.getTime()) {
            startDate.setDate(startDate.getDate() - 1);
        }

        // Calculate the end time (19:30 UTC)
        const endDate = new Date(startDate);
        endDate.setUTCHours(OFF_HOURS_END_UTC.hour, OFF_HOURS_END_UTC.minute, 59, 999);

        logger.info(`Searching for transactions between 02:30 AM - 03:30 AM Makassar time`);
        logger.info(`Time range (UTC): ${startDate.toISOString()} to ${endDate.toISOString()}`);

        // Find transactions with startTime in the off-hours range
        const offHoursTransactions = await prisma.transaction.findMany({
            where: {
                startTime: {
                    gte: startDate,
                    lte: endDate,
                },
            },
            select: {
                id: true,
                cashierName: true,
                customerName: true,
                startTime: true,
                location: true,
                totalAmount: true,
            },
        });

        if (offHoursTransactions.length === 0) {
            logger.info("✅ No off-hours transactions to clean up.");
            return;
        }

        logger.info(`Found ${offHoursTransactions.length} off-hours transaction(s) to delete`);

        // Get the IDs to delete
        const transactionIds = offHoursTransactions.map((t) => t.id);

        // Delete the transactions
        const deleteResult = await prisma.transaction.deleteMany({
            where: {
                id: {
                    in: transactionIds,
                },
            },
        });

        logger.info(
            `🗑️ Deleted ${deleteResult.count} off-hours transaction(s): ${transactionIds.join(", ")}`
        );

        // Log details of deleted transactions
        offHoursTransactions.forEach((t) => {
            const makassarTime = new Date(t.startTime);
            makassarTime.setHours(makassarTime.getHours() + 8); // Convert UTC to UTC+8
            logger.info(
                `   - ID: ${t.id}, Cashier: ${t.cashierName}, Customer: ${t.customerName}, StartTime: ${t.startTime} UTC (${makassarTime.toTimeString()} Makassar), Location: ${t.location}, Amount: ${t.totalAmount}`
            );
        });
    } catch (error) {
        logger.error("❌ Error during off-hours transaction cleanup:", error);
    }
};

/**
 * Start the cron jobs for transaction management
 * 1. Fix system cashier transactions - runs every 10 minutes
 * 2. Fix PS payment type transactions - runs every 10 minutes
 * 3. Cleanup short duration transactions - runs every 10 minutes
 * 4. Cleanup off-hours transactions (02:30-03:30 AM) - runs every day at 4 AM UTC
 */
export const startTransactionCleanupCron = (): void => {
    logger.info("⏰ Starting transaction cleanup cron jobs...");

    // Validate cron schedules
    if (!cron.validate(FIX_SYSTEM_CASHIER_SCHEDULE)) {
        logger.error("❌ Invalid cron schedule for fixing system cashier:", FIX_SYSTEM_CASHIER_SCHEDULE);
        return;
    }

    if (!cron.validate(CLEANUP_SHORT_TRANSACTIONS_SCHEDULE)) {
        logger.error("❌ Invalid cron schedule for cleanup:", CLEANUP_SHORT_TRANSACTIONS_SCHEDULE);
        return;
    }

    if (!cron.validate(FIX_PS_PAYMENT_TYPE_SCHEDULE)) {
        logger.error("❌ Invalid cron schedule for PS payment type fix:", FIX_PS_PAYMENT_TYPE_SCHEDULE);
        return;
    }

    if (!cron.validate(CLEANUP_OFF_HOURS_TRANSACTIONS_SCHEDULE)) {
        logger.error("❌ Invalid cron schedule for off-hours cleanup:", CLEANUP_OFF_HOURS_TRANSACTIONS_SCHEDULE);
        return;
    }

    // Schedule cron job 1: Fix system cashier transactions - runs every 10 minutes
    cron.schedule(FIX_SYSTEM_CASHIER_SCHEDULE, fixSystemCashierTransactions);
    logger.info(
        `✅ System cashier fix cron job scheduled to run at: ${FIX_SYSTEM_CASHIER_SCHEDULE} (every 10 minutes)`
    );

    // Schedule cron job 2: Fix PS payment type - runs every 10 minutes
    cron.schedule(FIX_PS_PAYMENT_TYPE_SCHEDULE, fixPsPaymentTypeTransactions);
    logger.info(
        `✅ PS payment type fix cron job scheduled to run at: ${FIX_PS_PAYMENT_TYPE_SCHEDULE} (every 10 minutes)`
    );

    // Schedule cron job 3: Cleanup short transactions - runs every 10 minutes
    cron.schedule(CLEANUP_SHORT_TRANSACTIONS_SCHEDULE, cleanupShortTransactions);
    logger.info(
        `✅ Short transaction cleanup cron job scheduled to run at: ${CLEANUP_SHORT_TRANSACTIONS_SCHEDULE} (every 10 minutes)`
    );

    // Schedule cron job 4: Cleanup off-hours transactions - runs every day at 4 AM Makassar
    cron.schedule(CLEANUP_OFF_HOURS_TRANSACTIONS_SCHEDULE, cleanupOffHoursTransactions);
    logger.info(
        `✅ Off-hours transaction cleanup cron job scheduled to run at: ${CLEANUP_OFF_HOURS_TRANSACTIONS_SCHEDULE} (every day at 4 AM Makassar = 8 PM UTC)`
    );
};

// Export the off-hours cleanup function to run manually
export { cleanupOffHoursTransactions };
