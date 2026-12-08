import { Router } from 'express';
import * as products from '../controllers/products.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/:barcode', products.lookup);

export default router;
