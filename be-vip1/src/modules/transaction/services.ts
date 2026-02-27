import { prisma } from "../../utils/prisma";

export interface GetTransactionsParams {
  startDate?: string;
  endDate?: string;
  createBy?: string;
  userName?: string;
}

export const createTransactionService = async (data: any) => {
  return prisma.transaction.create({
    data: {
      cashierName: data.cashierName,
      customerName: data.customerName,
      switch: data.switch,
      startTime: data.startTime,
      endTime: data.endTime,
      durationSeconds: data.durationSeconds,
      paymentType: data.paymentType,
      paymentOption: data.paymentOption,
      pricingType: data.pricingType,
      location: data.location,
      promoId: data.promoId,
      tableId: data.tableId,
      totalAmount: data.totalAmount,
      note: data.note,
    }
  });
};


export const getTransactionsService = async (params?: GetTransactionsParams) => {
  const where: any = {};

  // Filter by date range if provided
  if (params?.startDate || params?.endDate) {
    where.createdAt = {};

    // Use the provided date or default to today
    const startDateStr = params.startDate || params.endDate;
    const endDateStr = params.endDate || params.startDate;

    if (startDateStr) {
      // Parse the date string (expects YYYY-MM-DD format)
      const [year, month, day] = startDateStr.split('-').map(Number);

      // Start from 05:00 AM on the start date (business day in UTC+8)
      // Convert to UTC by subtracting 8 hours from 05:00
      // 05:00 UTC+8 = 21:00 UTC previous day
      const start = new Date(Date.UTC(year, month - 1, day - 1, 21, 0, 0));
      where.createdAt.gte = start;
    }

    if (endDateStr) {
      // Parse the date string (expects YYYY-MM-DD format)
      const [year, month, day] = endDateStr.split('-').map(Number);

      // End at 04:59:59 AM on the next day (business day in UTC+8)
      // Convert to UTC by subtracting 8 hours from 05:00 next day
      // 05:00 UTC+8 next day = 21:00 UTC same day
      const end = new Date(Date.UTC(year, month - 1, day, 21, 0, 0));
      where.createdAt.lt = end;
    }
  }

  // Filter by user name (employee name)
  if (params?.userName) {
    where.cashierName = params.userName;
  }

  return prisma.transaction.findMany({
    where,
    orderBy: {
      createdAt: 'desc',
    },
  });
};


/**
 * Get unpaid transactions (paymentType = 'bb')
 */
export const getUnpaidTransactionsService = async () => {
  return prisma.transaction.findMany({
    where: {
      paymentType: "bb",
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

/**
 * Update transaction payment type
 */
export const updateTransactionPaymentService = async (
  id: string,
  data: {
    paymentType?: "tunai" | "qris" | "bb";
    customerName?: string;
  },
) => {
  return prisma.transaction.update({
    where: { id },
    data: {
      ...data,
      updatedAt: new Date(),
    },
  });
};

/**
 * Get transaction by ID
 */
export const getTransactionByIdService = async (id: string) => {
  return prisma.transaction.findUnique({
    where: { id },
  });
};
