import { Router } from 'express';
import {
    getAllProducts,
    getAvailableProducts,
    getProductsByCategory,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct,
    toggleProductAvailability
} from './controller';
import { validateCreateProduct, validateUpdateProduct } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(getAllProducts));
router.get('/available', catchAsync(getAvailableProducts));
router.get('/category/:categoryId', catchAsync(getProductsByCategory));
router.get('/:id', catchAsync(getProduct));
router.post('/', validateCreateProduct, catchAsync(createProduct));
router.patch('/:id', validateUpdateProduct, catchAsync(updateProduct));
router.patch('/:id/toggle-availability', catchAsync(toggleProductAvailability));
router.delete('/:id', catchAsync(deleteProduct));

export default router;
