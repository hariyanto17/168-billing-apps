import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { createTransactionRequest } from "../../utils/interface";
import { responseHandler } from "../../utils/responeHandler";
import {
  createTransactionService,
  getTransactionsService,
  getUnsyncedTransactionsService,
  syncTransactionService,
  getUnpaidTransactionsService,
  updateTransactionPaymentService,
  getTransactionByIdService,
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

/**
 * Get unpaid transactions (paymentType = 'bb')
 */
export const getUnpaidTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getUnpaidTransactionsService();
    return responseHandler.ok(
      res,
      result,
      "Berhasil mendapatkan daftar transaksi belum bayar",
    );
  } catch (error) {
    next(
      new AppError(
        "INTERNAL_SERVER_ERROR",
        "Gagal mengambil unpaid transactions",
      ),
    );
  }
};

/**
 * Get transaction by ID
 */
export const getTransactionById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const result = await getTransactionByIdService(id);

    if (!result) {
      return next(new AppError("NOT_FOUND", "Transaction not found"));
    }

    return responseHandler.ok(
      res,
      result,
      "Berhasil mendapatkan detail transaksi",
    );
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Gagal mengambil transaction"));
  }
};

/**
 * Update transaction payment type
 */
export const updateTransactionPayment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const result = await updateTransactionPaymentService(id, req.body);

    return responseHandler.ok(
      res,
      result,
      "Berhasil mengupdate pembayaran transaksi",
    );
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Gagal mengupdate transaction"));
  }
};
