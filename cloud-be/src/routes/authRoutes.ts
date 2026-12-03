import { Request, Response, Router } from "express";
import {
  authenticateUser,
  registerEmployee,
  UserRole,
} from "../services/authService";

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles: UserRole[] = ["admin", "employee"];

router.post("/auth/login", async (req: Request, res: Response) => {
  const { email, password, expectedRole } = req.body ?? {};

  if (
    typeof email !== "string" ||
    !emailPattern.test(email) ||
    typeof password !== "string" ||
    !roles.includes(expectedRole)
  ) {
    return res.status(400).json({
      status: "error",
      code: "INVALID_LOGIN_REQUEST",
      message: "Email, password, dan role aplikasi wajib diisi dengan benar.",
    });
  }

  try {
    const result = await authenticateUser(email, password, expectedRole);
    if (!result) {
      return res.status(401).json({
        status: "error",
        code: "INVALID_CREDENTIALS",
        message: "Email/password salah, akun nonaktif, atau role tidak sesuai.",
      });
    }

    return res.json({
      status: "success",
      message: "Login berhasil.",
      data: result,
    });
  } catch (error) {
    console.error("[Auth] Login failed:", error);
    return res.status(500).json({
      status: "error",
      code: "AUTH_UNAVAILABLE",
      message: "Layanan login sedang tidak tersedia.",
    });
  }
});

router.post("/auth/register", async (req: Request, res: Response) => {
  const { name, email, password } = req.body ?? {};

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 120 ||
    typeof email !== "string" ||
    !emailPattern.test(email) ||
    email.length > 254 ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  ) {
    return res.status(400).json({
      status: "error",
      code: "INVALID_REGISTER_REQUEST",
      message: "Nama, email, atau password tidak memenuhi persyaratan.",
    });
  }

  try {
    await registerEmployee(name, email, password);
    return res.status(201).json({
      status: "success",
      message: "Registrasi berhasil. Akun menunggu aktivasi admin.",
      data: { message: "Registrasi berhasil. Akun menunggu aktivasi admin." },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return res.status(409).json({
        status: "error",
        code: "EMAIL_ALREADY_EXISTS",
        message: "Email sudah terdaftar.",
      });
    }

    console.error("[Auth] Registration failed:", error);
    return res.status(500).json({
      status: "error",
      code: "REGISTRATION_UNAVAILABLE",
      message: "Registrasi tidak dapat diproses.",
    });
  }
});

export default router;
