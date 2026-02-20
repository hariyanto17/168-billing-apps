import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errorHandler';
import { ERROR_CODE } from '../utils/interface';
import { verifyToken } from '../utils/jwt';

export interface AuthRequest extends Request {
    user?: {
        userId: string;
        email: string;
        role: string;
    };
}

export const authenticate = (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new AppError(
                ERROR_CODE.UNAUTHORIZED.code,
                'Token tidak ditemukan'
            );
        }

        const token = authHeader.substring(7); // Remove 'Bearer ' prefix
        const decoded = verifyToken(token);

        req.user = {
            userId: decoded.userId,
            email: decoded.email,
            role: decoded.role,
        };

        next();
    } catch (error) {
        next(error);
    }
};

export const requireAdmin = (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    if (req.user?.role !== 'admin') {
        return next(
            new AppError(ERROR_CODE.FORBIDDEN.code, 'Akses hanya untuk admin')
        );
    }
    next();
};
