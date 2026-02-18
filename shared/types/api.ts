// shared/types/api.ts

export interface ApiResponseSuccess<T, M = null> {
    status: "success";
    message: string;
    data: T;
    meta?: M;
}

export interface ApiResponseError {
    status: "error";
    code: string;
    message: string;
}

export type ApiResponse<T, M = null> = ApiResponseSuccess<T, M> | ApiResponseError;
