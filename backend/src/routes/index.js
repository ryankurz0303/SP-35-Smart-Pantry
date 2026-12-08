import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import pantryRoutes from './pantry.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import productRoutes from './products.routes.js';
import recipeRoutes from './recipes.routes.js';
import mealPlanRoutes from './mealPlan.routes.js';
import groceryRoutes from './grocery.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/pantry', pantryRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/products', productRoutes);
router.use('/recipes', recipeRoutes);
router.use('/meal-plans', mealPlanRoutes);
router.use('/grocery', groceryRoutes);

export default router;
