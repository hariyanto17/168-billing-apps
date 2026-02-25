import { prisma } from "../../utils/prisma";

export interface GetTransactionsParams {
  startDate?: string;
  endDate?: string;
  createBy?: string;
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

    if (params.startDate) {
      // Start from 05:00 AM on the start date (business day)
      const start = new Date(params.startDate);
      start.setHours(5, 0, 0, 0);
      where.createdAt.gte = start;
    }

    if (params.endDate) {
      // End at 04:59:59 AM on the end date (next business day)
      const end = new Date(params.endDate);
      end.setHours(5, 0, 0, 0);
      end.setDate(end.getDate() + 1);
      where.createdAt.lt = end;
    }
  }

  // Filter by cashier if provided
  if (params?.createBy) {
    where.cashierName = params.createBy;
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
