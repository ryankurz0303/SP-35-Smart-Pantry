import * as plans from '../services/mealPlan.service.js';
import { isValidDate } from '../utils/validate.js';
import { httpError } from '../utils/httpError.js';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const MAX_RANGE_DAYS = 62;

export function dateRange(source) {
  const { start, end } = source;
  if (!isValidDate(start) || !isValidDate(end)) throw httpError(400, 'start and end must be real dates in YYYY-MM-DD format.');
  const days = (Date.parse(end) - Date.parse(start)) / 86400000;
  if (days < 0 || days > MAX_RANGE_DAYS) throw httpError(400, `end must be on or after start, at most ${MAX_RANGE_DAYS} days later.`);
  return { start, end };
}

function slot(req) {
  const { date, mealType } = req.params;
  if (!isValidDate(date)) throw httpError(400, 'date must be a real date in YYYY-MM-DD format.');
  if (!MEAL_TYPES.includes(mealType)) throw httpError(400, `mealType must be one of: ${MEAL_TYPES.join(', ')}.`);
  return [date, mealType];
}

export async function list(req, res) {
  const { start, end } = dateRange(req.query);
  res.json({ meals: await plans.listMeals(req.user.id, start, end) });
}

export async function set(req, res) {
  const [date, mealType] = slot(req);
  const body = req.body ?? {};
  const spoonacularId = body.spoonacularId == null ? null : Number(body.spoonacularId);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (spoonacularId !== null && (!Number.isInteger(spoonacularId) || spoonacularId <= 0)) throw httpError(400, 'spoonacularId must be a positive whole number.');
  if (spoonacularId === null && (!title || title.length > 255)) throw httpError(400, 'Give a recipe (spoonacularId) or a meal title (max 255 characters).');
  res.json({ meal: await plans.setMeal(req.user.id, date, mealType, { spoonacularId, title }) });
}

export async function remove(req, res) {
  await plans.removeMeal(req.user.id, ...slot(req));
  res.status(204).end();
}
