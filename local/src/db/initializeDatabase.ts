import { prisma } from "./prisma";

export const initializeDatabase = async (): Promise<void> => {
  await prisma.$connect();
  await prisma.localInstallation.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  await prisma.localAuthorizationState.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
};
