import { Router } from 'express';
import {
    getAllKitchens,
    getKitchen,
    createKitchen,
    updateKitchen,
    deleteKitchen,
} from './controller';
import { validateCreateKitchen, validateUpdateKitchen } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(getAllKitchens));
router.get('/:id', catchAsync(getKitchen));
router.post('/', validateCreateKitchen, catchAsync(createKitchen));
router.patch('/:id', validateUpdateKitchen, catchAsync(updateKitchen));
router.delete('/:id', catchAsync(deleteKitchen));

export default router;