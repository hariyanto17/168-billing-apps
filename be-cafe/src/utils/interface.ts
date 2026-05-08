import { Request } from "express";

export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "CONFLICT"
  | "INTERNAL_SERVER_ERROR"
  | "TOO_MANY_REQUESTS"
  | "SERVICE_UNAVAILABLE";

interface ErrorCodeDetails {
  code: ErrorCode;
  message: string;
  httpStatus: number;
}

export type ERROR_CODE_TYPE = Record<string, ErrorCodeDetails>;

export const ERROR_CODE: ERROR_CODE_TYPE = {
  BAD_REQUEST: {
    code: "BAD_REQUEST",
    message: "Bad Request",
    httpStatus: 400,
  },
  UNAUTHORIZED: {
    code: "UNAUTHORIZED",
    message: "Unauthorized",
    httpStatus: 401,
  },
  FORBIDDEN: {
    code: "FORBIDDEN",
    message: "Forbidden",
    httpStatus: 403,
  },
  NOT_FOUND: {
    code: "NOT_FOUND",
    message: "Not Found",
    httpStatus: 404,
  },
  METHOD_NOT_ALLOWED: {
    code: "METHOD_NOT_ALLOWED",
    message: "Method Not Allowed",
    httpStatus: 405,
  },
  CONFLICT: {
    code: "CONFLICT",
    message: "Conflict",
    httpStatus: 409,
  },
  INTERNAL_SERVER_ERROR: {
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal Server Error",
    httpStatus: 500,
  },
  TOO_MANY_REQUESTS: {
    code: "TOO_MANY_REQUESTS",
    message: "Too Many Requests",
    httpStatus: 429,
  },
  SERVICE_UNAVAILABLE: {
    code: "SERVICE_UNAVAILABLE",
    message: "Service Unavailable",
    httpStatus: 503,
  },
};

export type ApiStatus = "success" | "error";

interface ApiResposeSuccess<T, M> {
  status: "success";
  message: string;
  data: T;
  meta: M;
}

interface ApiResponseError {
  status: "error";
  code: ErrorCode;
  message: string;
}

export type ApiResponse<T, M> = ApiResposeSuccess<T, M> | ApiResponseError;

export interface RelayControllerRequest extends Request {
  body: {
    relay: number;
    on: boolean;
  };
}

export interface LoginRequest extends Request {
  body: {
    email: string;
    password: string;
    fcmToken?: string | null;
  };
}

export interface RegisterRequest extends Request {
  body: {
    id: string;
    name: string;
    email: string;
    password: string;
  };
}

export interface ControlRequest extends Request {
  body: {
    relay: number;
    on: boolean;
  };
}

export interface CafeOrderRequest extends Request {
  body: {
    id: string;
    customerName: string;
    tableName: string;
    paymentType: 'tunai' | 'qris' | 'bb';
    status: string;
    totalAmount: number;
    createdAt: string;
    updatedAt: string;
    note?: string;
    orderItems: {
      productId: string;
      productName?: string;
      quantity: number;
      price: number;
      status?: string;
    }[];
  };
}
