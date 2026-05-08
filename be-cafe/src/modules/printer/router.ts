import { Router } from 'express';
import { printCafeOrder } from './controller';
import { validatePrintCafeOrder } from './validation';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.post('/cafe', validatePrintCafeOrder, catchAsync(printCafeOrder));

export default router;
