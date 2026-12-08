import { Router } from 'express';
import * as plans from '../controllers/mealPlan.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/', plans.list); // ?start=YYYY-MM-DD&end=YYYY-MM-DD
router.put('/:date/:mealType', plans.set); // { spoonacularId } or { title }
router.delete('/:date/:mealType', plans.remove);

export default router;
