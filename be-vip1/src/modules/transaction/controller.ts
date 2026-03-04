import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errorHandler";
import { createTransactionRequest } from "../../utils/interface";
import { responseHandler } from "../../utils/responeHandler";
import {
  createTransactionService,
  getTransactionByIdService,
  getTransactionsService,
  getUnpaidTransactionsService,
  updateTransactionPaymentService,
  processSplitPaymentService,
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


export const getTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { startDate, endDate, createBy, userName } = req.query as {
    startDate?: string;
    endDate?: string;
    createBy?: string;
    userName?: string;
  };

  const result = await getTransactionsService({ startDate, endDate, createBy, userName });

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

/**
 * Process split payment for a transaction
 */
export const processSplitPayment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params as { id: string };
    const result = await processSplitPaymentService(id, req.body);

    return responseHandler.ok(
      res,
      result,
      "Berhasil memproses pembayaran split",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memproses pembayaran split";
    next(new AppError("INTERNAL_SERVER_ERROR", message));
  }
};
