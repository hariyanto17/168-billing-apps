import { Router } from 'express';
import {
    getAllProductOrders,
    getProductOrder,
    getProductOrdersByTable,
    getProductOrdersByStatus,
    createProductOrder,
    updateProductOrderStatus,
    deleteProductOrder,
    getTodayPendingOrders,
    getTodayConfirmedOrders
} from './controller';
import { validateCreateProductOrder, validateUpdateStatus } from './validation';
import { catchAsync } from 'src/utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(getAllProductOrders));
router.get('/today/pending', catchAsync(getTodayPendingOrders));
router.get('/today/confirmed', catchAsync(getTodayConfirmedOrders));
router.get('/table/:tableId', catchAsync(getProductOrdersByTable));
router.get('/status/:status', catchAsync(getProductOrdersByStatus));
router.get('/:id', catchAsync(getProductOrder));
router.post('/', validateCreateProductOrder, catchAsync(createProductOrder));
router.patch('/:id/status', validateUpdateStatus, catchAsync(updateProductOrderStatus));
router.delete('/:id', catchAsync(deleteProductOrder));

export default router;
