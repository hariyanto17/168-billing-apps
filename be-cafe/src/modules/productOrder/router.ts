import { Router } from 'express';
import {
    getAllProductOrders,
    getProductOrder,
    getProductOrdersByTable,
    getProductOrdersByStatus,
    getProductOrdersBySyncStatus,
    getProductOrdersFiltered,
    createProductOrder,
    updateProductOrderStatus,
    updateKitchenGroupStatus,
    updateProductOrderPaymentType,
    updateProductOrderSyncStatus,
    deleteProductOrder,
    getTodayPendingOrders,
    getTodayOrdersByStatus
} from './controller';
import { validateCreateProductOrder, validateUpdateStatus, validateUpdatePaymentType, validateUpdateSyncStatus } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(getAllProductOrders));
router.get('/orders', catchAsync(getProductOrdersFiltered));
router.get('/today/pending', catchAsync(getTodayPendingOrders));
router.get('/today/:status', catchAsync(getTodayOrdersByStatus));
router.get('/table/:tableId', catchAsync(getProductOrdersByTable));
router.get('/status/:status', catchAsync(getProductOrdersByStatus));
router.get('/syncStatus', catchAsync(getProductOrdersBySyncStatus));
router.get('/:id', catchAsync(getProductOrder));
router.post('/', validateCreateProductOrder, catchAsync(createProductOrder));
router.patch('/:id/status', validateUpdateStatus, catchAsync(updateProductOrderStatus));
router.patch('/:id/kitchen/:kitchenId/status', validateUpdateStatus, catchAsync(updateKitchenGroupStatus));
router.patch('/:id/paymentType', validateUpdatePaymentType, catchAsync(updateProductOrderPaymentType));
router.patch('/:id/syncStatus', validateUpdateSyncStatus, catchAsync(updateProductOrderSyncStatus));
router.delete('/:id', catchAsync(deleteProductOrder));

export default router;
