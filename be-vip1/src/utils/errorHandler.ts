import { ErrorRequestHandler, NextFunction, Request, Response } from "express";
import { ApiResponse, ERROR_CODE, ErrorCode } from "./interface";
import { logger } from "./logger";

export const errorHander: ErrorRequestHandler = (
  err: AppError | Error,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  console.log('err', err)
  if (err instanceof AppError) {
    const response: ApiResponse<null, null> = {
      status: "error",
      code: err.code,
      message: err.message,
    };
    logger.error(response);
    return res.status(err.httpStatus).json(response);
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    err.status === 400 &&
    "body" in err
  ) {
    const response: ApiResponse<null, null> = {
      status: "error",
      code: ERROR_CODE.BAD_REQUEST.code,
      message: "Invalid JSON format",
    };
    logger.error(response);
    return res.status(ERROR_CODE.BAD_REQUEST.httpStatus).json(response);
  }

  const response: ApiResponse<null, null> = {
    status: "error",
    code: (ERROR_CODE?.INTERNAL_SERVER_ERROR?.code as ErrorCode) || "INTERNAL_SERVER_ERROR",
    message: err?.message || ERROR_CODE?.INTERNAL_SERVER_ERROR?.message || "Internal Server Error",
  };
  logger.error(response);
  res.status(ERROR_CODE?.INTERNAL_SERVER_ERROR?.httpStatus || 500).json(response);
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;

  constructor(errorCode: ErrorCode, message: string) {
    super(ERROR_CODE[errorCode].message);
    this.message = message ?? ERROR_CODE[errorCode].message;
    this.code = ERROR_CODE[errorCode].code as ErrorCode;
    this.httpStatus = ERROR_CODE[errorCode].httpStatus;
  }
}
