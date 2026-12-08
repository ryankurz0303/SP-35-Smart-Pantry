import { Router } from 'express';
import * as pantry from '../controllers/pantry.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/', pantry.list);
router.post('/', pantry.create);
router.put('/:id', pantry.update);
router.delete('/:id', pantry.remove);

export default router;
