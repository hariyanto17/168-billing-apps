import { Router } from 'express';
import { generateAllQrCodes, generateQrCode } from './controller';
import { catchAsync } from '../../utils/catchAsyc';

const router = Router();

router.get('/', catchAsync(generateAllQrCodes));
router.get('/:tableId', catchAsync(generateQrCode));

export default router;