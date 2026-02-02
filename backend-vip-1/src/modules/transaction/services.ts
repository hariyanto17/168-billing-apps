import { Transaction } from "../../generated/prisma/client";
import { prisma } from "../../utils/prisma";

export const createTransactionService = async (data: Transaction) => {
  return prisma.transaction.create({
    data,
  });
};

export const syncTransactionService = async (id: string) => {
  return prisma.transaction.update({
    where: {
      id,
    },
    data: {
      syncStatus: true,
    },
  });
};

export const getTransactionsService = async () => {
  return prisma.transaction.findMany();
};

export const getUnsyncedTransactionsService = async () => {
  return prisma.transaction.findMany({
    where: {
      syncStatus: false,
    },
  });
};
