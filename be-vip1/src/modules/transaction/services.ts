import { prisma } from "../../utils/prisma";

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


export const getTransactionsService = async () => {
  return prisma.transaction.findMany();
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
