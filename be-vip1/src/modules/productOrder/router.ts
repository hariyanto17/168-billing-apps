import { Router, Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsyc';
import * as productOrderService from './services';

const router = Router();

router.get('/products', catchAsync(async (req: Request, res: Response) => {
    const response = await fetch('http://192.168.1.13:3002/api/products');
    const data = await response.json();
    return res.json(data);
}));

router.get('/products/categories', catchAsync(async (req: Request, res: Response) => {
    const response = await fetch('http://192.168.1.13:3002/api/product-categories');
    const data = await response.json();
    return res.json(data);
}));

router.get('/products/:id', catchAsync(async (req: Request, res: Response) => {
    const response = await fetch(`http://192.168.1.13:3002/api/products/${req.params.id}`);
    const data = await response.json();
    return res.json(data);
}));

router.post('/', catchAsync(async (req: Request, res: Response) => {
    const result = await productOrderService.createProductOrder(req.body);
    return res.status(201).json(result);
}));

export default router;