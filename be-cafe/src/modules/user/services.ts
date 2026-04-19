import { prisma } from "../../utils/prisma";
import { logger } from "../../utils/logger";

export const getUserByUid = async (uid: string) => {
  try {
    const user = await prisma.user.findUnique({
      where: { uid },
    });
    return user;
  } catch (error) {
    logger.error("Error fetching user by UID:", error);
    throw error;
  }
};

export const getUserById = async (id: string) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id },
    });
    return user;
  } catch (error) {
    logger.error("Error fetching user:", error);
    throw error;
  }
};

export const getAllUsers = async () => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
    });
    return users;
  } catch (error) {
    logger.error("Error fetching users:", error);
    throw error;
  }
};

export const createUser = async (data: any) => {
  try {
    const user = await prisma.user.create({
      data: {
        uid: data.uid,
        email: data.email,
        name: data.name,
        password: data.password || '',
        role: data.role || "employee",
        fcmToken: data.fcmToken || null,
        isActive: data.isActive || false,
      },
    });
    return user;
  } catch (error) {
    logger.error("Error creating user:", error);
    throw error;
  }
};

export const updateUser = async (uid: string, data: any) => {
  try {
    const user = await prisma.user.update({
      where: { uid },
      data: {
        name: data.name,
        email: data.email,
        role: data.role,
        fcmToken: data.fcmToken,
        isActive: data.isActive,
      },
    });
    return user;
  } catch (error) {
    logger.error("Error updating user:", error);
    throw error;
  }
};

/**
 * Upsert user - create if not exists, update if exists
 * Used for syncing from Firestore
 */
export const upsertUser = async (uid: string, data: any) => {
  try {
    const user = await prisma.user.upsert({
      where: { uid },
      create: {
        uid,
        email: data.email,
        name: data.name,
        password: data.password || '',
        role: data.role || "employee",
        fcmToken: data.fcmToken || null,
        isActive: data.isActive || false,
      },
      update: {
        name: data.name,
        email: data.email,
        role: data.role,
        fcmToken: data.fcmToken,
        isActive: data.isActive,
      },
    });
    return user;
  } catch (error) {
    logger.error("Error upserting user:", error);
    throw error;
  }
};

export const deleteUser = async (uid: string) => {
  try {
    const user = await prisma.user.delete({
      where: { uid },
    });
    return user;
  } catch (error) {
    logger.error("Error deleting user:", error);
    throw error;
  }
};

export const updateFcmToken = async (uid: string, fcmToken: string) => {
  try {
    const user = await prisma.user.update({
      where: { uid },
      data: { fcmToken },
    });
    return user;
  } catch (error) {
    logger.error("Error updating FCM token:", error);
    throw error;
  }
};
