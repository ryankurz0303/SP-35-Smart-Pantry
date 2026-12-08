import { findRecipes, getRecipe, FILTERS } from '../services/spoonacular.service.js';
import { httpError } from '../utils/httpError.js';

export async function search(req, res) {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const filter = req.query.filter || 'pantry';
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Object.hasOwn(FILTERS, filter)) throw httpError(400, `filter must be one of: ${Object.keys(FILTERS).join(', ')}.`);
  if (!Number.isInteger(offset) || offset < 0 || offset > 900) throw httpError(400, 'offset must be a whole number from 0 to 900.');
  res.json(await findRecipes(req.user.id, { q, filter, offset }));
}

export async function details(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw httpError(404, 'Recipe not found.');
  res.json({ recipe: await getRecipe(req.user.id, id) });
}
