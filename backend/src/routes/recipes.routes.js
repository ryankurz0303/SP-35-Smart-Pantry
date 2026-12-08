import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as recipes from '../controllers/recipes.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

// Protects the shared Spoonacular quota from one user (or a stuck loop) burning it: 30 requests per user per minute.
const recipeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `user:${req.user.id}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many recipe requests. Wait a minute and try again.' } },
});

router.use(requireAuth, recipeLimiter);
router.get('/', recipes.search);
router.get('/:id', recipes.details);

export default router;
