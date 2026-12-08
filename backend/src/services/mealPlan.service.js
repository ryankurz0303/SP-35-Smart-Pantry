import { query } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { saveRecipe } from './spoonacular.service.js';

// Every query is scoped by user_id. recipeId in responses is the Spoonacular id (what the app uses to open details).
const SELECT = `SELECT mp.id, mp.plan_date AS date, mp.meal_type AS mealType, mp.title,
    r.spoonacular_id AS recipeId, r.image_url AS image, r.ready_in_minutes AS readyInMinutes
  FROM meal_plans mp LEFT JOIN recipes r ON r.id = mp.recipe_id`;

export function listMeals(userId, start, end) {
  return query(
    `${SELECT} WHERE mp.user_id = ? AND mp.plan_date BETWEEN ? AND ?
      ORDER BY mp.plan_date, FIELD(mp.meal_type, 'breakfast', 'lunch', 'dinner', 'snack')`,
    [userId, start, end],
  );
}

// Assigns (or replaces) the meal in one slot: a Spoonacular recipe or a free-text meal like "Leftovers".
export async function setMeal(userId, date, mealType, { spoonacularId, title }) {
  let recipeId = null;
  if (spoonacularId) ({ id: recipeId, title } = await saveRecipe(spoonacularId));
  await query(
    `INSERT INTO meal_plans (user_id, plan_date, meal_type, recipe_id, title) VALUES (?, ?, ?, ?, ?) AS new
     ON DUPLICATE KEY UPDATE recipe_id = new.recipe_id, title = new.title`,
    [userId, date, mealType, recipeId, title],
  );
  const [meal] = await query(`${SELECT} WHERE mp.user_id = ? AND mp.plan_date = ? AND mp.meal_type = ?`, [userId, date, mealType]);
  return meal;
}

export async function removeMeal(userId, date, mealType) {
  const result = await query('DELETE FROM meal_plans WHERE user_id = ? AND plan_date = ? AND meal_type = ?', [userId, date, mealType]);
  if (!result.affectedRows) throw httpError(404, 'No meal planned for that slot.');
}
