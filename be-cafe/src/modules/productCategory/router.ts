import { Router } from 'express';
import {
    getAllProductCategories,
    getProductCategory,
    createProductCategory,
    updateProductCategory,
    deleteProductCategory
} from './controller';
import { validateCreateProductCategory } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(getAllProductCategories));
router.get('/:id', catchAsync(getProductCategory));
router.post('/', validateCreateProductCategory, catchAsync(createProductCategory));
router.patch('/:id', catchAsync(updateProductCategory));
router.delete('/:id', catchAsync(deleteProductCategory));

export default router;
