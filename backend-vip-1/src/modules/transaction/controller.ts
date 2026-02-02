import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { createTransactionRequest } from "../../utils/interface";
import { responseHandler } from "../../utils/responeHandler";
import {
  createTransactionService,
  getTransactionsService,
  getUnsyncedTransactionsService,
  syncTransactionService,
} from "./services";

export const createTransaction = async (
  req: createTransactionRequest,
  res: Response,
  next: NextFunction,
) => {
  const result = await createTransactionService(req.body);

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.created(
    res,
    result,
    "Berhasil membuat transaksi baru",
  );
};

export const syncTransaction = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { id } = req.params;

  const result = await syncTransactionService(id as string);

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.ok(res, result, "Berhasil menyinkronkan transaksi");
};

export const getTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = await getTransactionsService();

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.ok(
    res,
    result,
    "Berhasil mendapatkan daftar transaksi",
  );
};

export const getUnsyncedTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = await getUnsyncedTransactionsService();

  if (result instanceof AppError) {
    next(result);
    return;
  }

  return responseHandler.ok(
    res,
    result,
    "Berhasil mendapatkan transaksi yang belum tersinkronkan",
  );
};
