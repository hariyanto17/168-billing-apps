import { NextFunction, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { LoginRequest, RegisterRequest } from "../../utils/interface";
import { responseHandler } from "../../utils/responeHandler";
import { loginService, registerService } from "./services";

export const login = async (
  req: LoginRequest,
  res: Response,
  next: NextFunction,
) => {
  const result = await loginService(req.body.email, req.body.password, req.body.fcmToken);

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.ok(res, result, "Login berhasil");
};

export const register = async (
  req: RegisterRequest,
  res: Response,
  next: NextFunction,
) => {
  const result = await registerService(req.body);

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.created(res, result, "Register berhasil");
};
