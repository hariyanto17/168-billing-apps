import { User } from "../../generated/prisma/client";
import { AppError } from "../../utils/errorHandler";
import { ERROR_CODE, RegisterRequest } from "../../utils/interface";
import { prisma } from "../../utils/prisma";
import bcrypt from "bcryptjs";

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

  const passwordMatch = await bcrypt.compare(password, user.password);
  if (!passwordMatch) {
    return new AppError(ERROR_CODE.UNAUTHORIZED.code, "Password salah");
  }

  return {
    uid: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
};

export const registerService = async (data: RegisterRequest["body"]) => {
  const hashedPassword = await bcrypt.hash(data.password, 10);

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
      id: data.id,
      name: data.name,
      email: data.email,
      password: hashedPassword,
      role: "employee",
      isActive: true,
    },
  });
  return newUser;
};
