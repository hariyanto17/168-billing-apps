import { sign, verify, TokenExpiredError } from 'jsonwebtoken';
import { AppError } from './errorHandler';
import { ERROR_CODE } from './interface';

import type { Secret } from 'jsonwebtoken';

const JWT_SECRET: Secret = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d' as any

export interface JwtPayload {
    userId: string;
    email: string;
    role: string;
}

export const generateToken = (payload: JwtPayload): string => {
    return sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

export const verifyToken = (token: string): JwtPayload => {
    try {
        const decoded = verify(token, JWT_SECRET) as JwtPayload;
        return decoded;
    } catch (error) {
        if (error instanceof TokenExpiredError) {
            throw new AppError(ERROR_CODE.UNAUTHORIZED.code, 'Token telah expired');
        }
        throw new AppError(ERROR_CODE.UNAUTHORIZED.code, 'Token tidak valid');
    }
};
