import { AppError } from "../../utils/errorHandler";
import { ERROR_CODE, RegisterRequest } from "../../utils/interface";
import { prisma } from "../../utils/prisma";

// Authentication is handled via Firebase Auth
// This service is for reference only

export const loginService = async (email: string, password: string) => {
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!user) {
    return new AppError(ERROR_CODE.UNAUTHORIZED.code, "User tidak ditemukan");
  }

  if (!user.isActive) {
    return new AppError(ERROR_CODE.FORBIDDEN.code, "User tidak aktif");
  }

  return {
    uid: user.uid,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
};

export const registerService = async (data: any) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  if (existingUser) {
    return new AppError(ERROR_CODE.CONFLICT.code, "Email sudah terdaftar");
  }

  const newUser = await prisma.user.create({
    data: {
      uid: data.uid,
      name: data.name,
      email: data.email,
      role: "employee",
      isActive: false,
    },
  });
  return newUser;
};
