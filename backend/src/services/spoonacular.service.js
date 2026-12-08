import config from '../config/index.js';
import pool, { query } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { ttlCache } from '../utils/ttlCache.js';
import { pantryHas } from '../utils/ingredients.js';

// Spoonacular food API. The key stays on the server and goes in the x-api-key header (never in URLs, logs or responses).
// Docs: https://spoonacular.com/food-api/docs
const BASE = 'https://api.spoonacular.com';
const TIMEOUT_MS = 10000;
export const PAGE_SIZE = 10;
const PANTRY_BATCH = 60; // findByIngredients has no offset: fetch once (1 + 0.6 points), then page from cache for free
const MAX_INGREDIENTS = 30;

// Results are cached for 1 hour so Load More, back-and-forth filtering and reopening details don't spend quota.
const cache = ttlCache(60 * 60 * 1000);

export const FILTERS = {
  pantry: {},
  quick: { maxReadyTime: 20 },
  vegetarian: { diet: 'vegetarian' },
  lowcal: { maxCalories: 500 }, // nutrient filter: +1 point per call, but returns calories
};

async function spoonacular(path, params) {
  if (!config.spoonacularApiKey) throw httpError(503, 'Recipe search is not set up on the server yet (missing Spoonacular API key).');
  let res;
  try {
    res = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
      headers: { 'x-api-key': config.spoonacularApiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw httpError(504, 'The recipe service took too long to respond. Try again.');
    throw httpError(502, "Couldn't reach the recipe service. Try again later.");
  }
  if (res.status === 402) throw httpError(503, "Today's recipe search limit has been reached. Try again tomorrow.");
  if (res.status === 429) throw httpError(429, 'Too many recipe searches at once. Wait a minute and try again.');
  if (res.status === 401 || res.status === 403) throw httpError(503, 'The recipe service rejected the server API key.');
  if (res.status === 404) throw httpError(404, 'Recipe not found.');
  if (!res.ok) throw httpError(502, 'The recipe service returned an error. Try again later.');
  const left = res.headers.get('x-api-quota-left');
  if (left !== null && Number(left) < 10) console.warn(`Spoonacular quota nearly used up: ${left} points left today`);
  return res.json();
}

// Ingredient names the user can actually cook with: in stock and not expired, use-soon items first.
async function pantryIngredients(userId) {
  const rows = await query(
    `SELECT name FROM pantry_items
      WHERE user_id = ? AND quantity > 0 AND (expiration_date IS NULL OR expiration_date >= CURDATE())
      ORDER BY expiration_date IS NULL, expiration_date, name`,
    [userId],
  );
  return [...new Set(rows.map((r) => r.name.trim().toLowerCase()))].slice(0, MAX_INGREDIENTS);
}

export { pantryHas };

const minutes = (v) => (Number.isFinite(v) && v > 0 ? v : null);

function card(r, used, missed) {
  return {
    id: r.id,
    title: r.title || 'Untitled recipe',
    image: r.image || null,
    readyInMinutes: minutes(r.readyInMinutes),
    calories: Math.round(r.nutrition?.nutrients?.find((n) => n.name === 'Calories')?.amount) || null,
    usedIngredientCount: used,
    missedIngredientCount: missed,
  };
}

function countFor(recipeIngredients, pantry) {
  const used = recipeIngredients.filter((i) => pantryHas(i.name || i.original || '', pantry)).length;
  return [used, recipeIngredients.length - used];
}

export async function findRecipes(userId, { q = '', filter = 'pantry', offset = 0 }) {
  const pantry = await pantryIngredients(userId);

  if (filter === 'pantry' && !q) {
    if (!pantry.length) return { recipes: [], total: 0, nextOffset: null, mode: 'pantry', pantryEmpty: true };
    const key = `pantry:${pantry.join(',')}`;
    let all = cache.get(key);
    if (!all) {
      all = await spoonacular('/recipes/findByIngredients', {
        ingredients: pantry.join(','), number: PANTRY_BATCH, ranking: 1, ignorePantry: true,
      });
      cache.set(key, all);
    }
    const page = all.slice(offset, offset + PAGE_SIZE)
      .map((r) => card(r, r.usedIngredientCount ?? 0, r.missedIngredientCount ?? 0));
    const next = offset + PAGE_SIZE;
    return { recipes: page, total: all.length, nextOffset: next < all.length ? next : null, mode: 'pantry' };
  }

  // Text search and filters: complexSearch supports offset, so each Load More is one (cached) call of PAGE_SIZE results.
  const params = {
    ...(q ? { query: q } : {}), ...FILTERS[filter],
    number: PAGE_SIZE, offset, fillIngredients: true, addRecipeInformation: true, instructionsRequired: true,
  };
  const key = `search:${JSON.stringify(params)}`;
  let data = cache.get(key);
  if (!data) {
    data = await spoonacular('/recipes/complexSearch', params);
    cache.set(key, data);
  }
  const recipes = (data.results || []).map((r) => {
    const ingredients = [...(r.usedIngredients || []), ...(r.missedIngredients || [])];
    return card(r, ...countFor(ingredients, pantry));
  });
  const total = Number(data.totalResults) || 0;
  const next = offset + PAGE_SIZE;
  return { recipes, total, nextOffset: next < total && next <= 900 ? next : null, mode: 'search' }; // API max offset is 900
}

// Spoonacular's plain `instructions` can be HTML; used only when there are no structured steps.
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);

async function recipeInfo(id) {
  const key = `info:${id}`;
  let info = cache.get(key);
  if (!info) {
    info = await spoonacular(`/recipes/${id}/information`, { includeNutrition: false });
    cache.set(key, info);
  }
  return info;
}

const upTo = (v, max) => (Number.isFinite(v) && v > 0 && v <= max ? Math.round(v) : null);
const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

// Saves a Spoonacular recipe and its ingredients (metric amounts where given) to MySQL the first time it's planned,
// so meal plans and grocery generation keep working after restarts without re-spending quota.
// Returns { id, title } of the local recipes row.
export async function saveRecipe(spoonacularId) {
  const [existing] = await query('SELECT id, title FROM recipes WHERE spoonacular_id = ?', [spoonacularId]);
  if (existing) return existing;

  const info = await recipeInfo(spoonacularId);
  const title = text(info.title, 255) || 'Untitled recipe';
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // IGNORE: if another request saved this recipe a moment ago, reuse that row (values are pre-validated above).
    const [result] = await conn.execute(
      `INSERT IGNORE INTO recipes (spoonacular_id, title, image_url, ready_in_minutes, servings, source_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [spoonacularId, title, text(info.image, 500), upTo(info.readyInMinutes, 65535), upTo(info.servings, 255), text(info.sourceUrl, 500)],
    );
    if (!result.affectedRows) {
      const [[row]] = await conn.execute('SELECT id, title FROM recipes WHERE spoonacular_id = ?', [spoonacularId]);
      await conn.commit();
      return row;
    }
    {
      let order = 0;
      for (const i of info.extendedIngredients || []) {
        const name = text(i.nameClean || i.name, 150);
        if (!name) continue;
        const metric = i.measures?.metric;
        const amount = Number(metric?.amount ?? i.amount);
        await conn.execute(
          'INSERT INTO recipe_ingredients (recipe_id, name, quantity, unit, aisle, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
          [result.insertId, name, Number.isFinite(amount) && amount > 0 && amount < 1e8 ? Math.round(amount * 100) / 100 : null,
            text(metric ? metric.unitShort : i.unit, 20), text(i.aisle, 100), order++],
        );
      }
    }
    await conn.commit();
    return { id: result.insertId, title };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getRecipe(userId, id) {
  const info = await recipeInfo(id);
  const pantry = await pantryIngredients(userId);
  const ingredients = (info.extendedIngredients || []).map((i) => ({
    text: i.original || [i.amount, i.unit, i.name].filter(Boolean).join(' ') || 'Ingredient',
    have: pantryHas(i.name || i.original || '', pantry),
  }));
  const steps = (info.analyzedInstructions || []).flatMap((block) => (block.steps || []).map((s) => s.step)).filter(Boolean);
  return {
    id: info.id,
    title: info.title || 'Untitled recipe',
    image: info.image || null,
    readyInMinutes: minutes(info.readyInMinutes),
    servings: minutes(info.servings),
    sourceName: info.sourceName || info.creditsText || null,
    sourceUrl: info.sourceUrl || info.spoonacularSourceUrl || null,
    ingredients,
    steps: steps.length ? steps : stripHtml(info.instructions),
    usedIngredientCount: ingredients.filter((i) => i.have).length,
    missedIngredientCount: ingredients.filter((i) => !i.have).length,
  };
}

export const _resetForTests = () => cache.clear();
