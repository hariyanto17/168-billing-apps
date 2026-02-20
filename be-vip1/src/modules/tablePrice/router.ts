import { Router } from 'express';
import { createTablePriceController, deleteTablePriceController, getTablePricesByTableIdController, updateTablePriceController } from './controller';

const router = Router();

router.post('/', createTablePriceController);
router.get('/', createTablePriceController);
router.get('/:id', getTablePricesByTableIdController);
router.patch('/:id', updateTablePriceController);
router.delete('/:id', deleteTablePriceController);

export default router;