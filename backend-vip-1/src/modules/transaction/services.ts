import { Transaction } from "../../generated/prisma/client";
import { prisma } from "../../utils/prisma";

export const createTransactionService = async (data: Transaction) => {
  return prisma.transaction.create({
    data: {
      createBy: data.createBy,
      customerName: data.customerName,
      switch: data.switch,
      startTime: data.startTime,
      endTime: data.endTime,
      durationSeconds: data.durationSeconds,
      paymentType: data.paymentType,
      transactionType: data.transactionType,
      paymentOption: data.paymentOption,
      tableId: data.tableId,
      totalAmount: data.totalAmount,
      promoId: data.promoId,
      pricingType: data.pricingType,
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
