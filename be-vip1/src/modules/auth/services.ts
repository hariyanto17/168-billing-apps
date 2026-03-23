import bcrypt from 'bcryptjs';
import { AppError } from "../../utils/errorHandler";
import { ERROR_CODE, RegisterRequest } from "../../utils/interface";
import { prisma } from "../../utils/prisma";
import { generateToken } from "../../utils/jwt";

export const loginService = async (email: string, password: string, fcmToken?: string | null) => {
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!user) {
    return new AppError(ERROR_CODE.UNAUTHORIZED.code, "Email tidak di temukan");
  }

  if (!user.isActive) {
    return new AppError(ERROR_CODE.FORBIDDEN.code, "User belum aktif");
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    return new AppError(ERROR_CODE.UNAUTHORIZED.code, "Password salah");
  }

  // Update FCM token if provided (even if null/empty to clear)
  if (fcmToken !== undefined) {
    await prisma.user.update({
      where: { id: user.id },
      data: { fcmToken: fcmToken || null },
    });
  }

  // Generate JWT token
  const token = generateToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      fcmToken: fcmToken !== undefined ? (fcmToken || null) : user.fcmToken,
      isActive: user.isActive,
    },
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

  // Hash password
  const hashedPassword = await bcrypt.hash(data.password, 10);

  const newUser = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashedPassword,
      role: data.role || "employee",
      fcmToken: data.fcmToken || null,
      isActive: data.role === "admin" ? true : false,
    },
  });

  return {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    role: newUser.role,
    isActive: newUser.isActive,
  };
};
