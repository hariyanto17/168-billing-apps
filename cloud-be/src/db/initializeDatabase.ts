import { prisma } from "./prisma";

export const initializeDatabase = async (): Promise<void> => {
  await prisma.$connect();
};
