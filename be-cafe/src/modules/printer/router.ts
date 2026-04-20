import { Router } from 'express';
import { printCafeOrder } from './controller';
import { validateCafeOrderData } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.post('/cafe', validateCafeOrderData, catchAsync(printCafeOrder));

export default router;
