import { Router } from 'express';
import {
    getAllPricingTiers,
    getPricingTier,
    createPricingTier,
    updatePricingTier,
    deletePricingTier
} from './controller';
import { validateCreatePricingTier } from './validation';

const router = Router();

router.get('/', getAllPricingTiers);
router.get('/:id', getPricingTier);
router.post('/', validateCreatePricingTier, createPricingTier);
router.patch('/:id', updatePricingTier);
router.delete('/:id', deletePricingTier);

export default router;
