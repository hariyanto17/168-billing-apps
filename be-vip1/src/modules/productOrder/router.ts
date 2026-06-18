import { Router, Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsyc';
import * as productOrderService from './services';
import { validateCreateProductOrder } from './validation';

const CAFE_API_URL = process.env.CAFE_API_URL || 'http://192.168.1.13:3002';

const proxyCafeJson = async (req: Request, res: Response, path: string) => {
    const response = await fetch(`${CAFE_API_URL}${path}`);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        return res.status(response.status).json(data);
    }

    return res.json(data);
};

const router = Router();

router.get('/products', catchAsync(async (req: Request, res: Response) => {
    return proxyCafeJson(req, res, '/api/products');
}));

router.get('/products/categories', catchAsync(async (req: Request, res: Response) => {
    return proxyCafeJson(req, res, '/api/product-categories');
}));

router.get('/products/:id', catchAsync(async (req: Request, res: Response) => {
    return proxyCafeJson(req, res, `/api/products/${req.params.id}`);
}));

router.post('/', validateCreateProductOrder, catchAsync(async (req: Request, res: Response) => {
    const result = await productOrderService.createProductOrder(req.body);
    return res.status(201).json(result);
}));

export default router;
