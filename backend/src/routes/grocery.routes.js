import { Router } from 'express';
import * as grocery from '../controllers/grocery.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/', grocery.list);
router.post('/', grocery.create);
router.post('/generate', grocery.generate); // { start, end } of the planned week
router.patch('/:id', grocery.update); // any of name, quantity, unit, section, isChecked, needsReview:false
router.delete('/:id', grocery.remove);

export default router;
