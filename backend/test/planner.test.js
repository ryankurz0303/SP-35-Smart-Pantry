// Meal planner + grocery list: routes, user isolation, persistence and generation logic.
// Spoonacular is stubbed (no real quota used); requests to our own test server go through untouched.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { request, registerUser, onCleanup } from './helpers.js';
import pool from '../src/db/pool.js';
import config from '../src/config/index.js';
import { computeSuggestions } from '../src/services/grocery.service.js';
import { _resetForTests as resetRecipes } from '../src/services/spoonacular.service.js';

const realFetch = globalThis.fetch;
let calls = [];
let recipeStub = {};
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1')) return realFetch(url, opts);
  calls.push(u);
  const id = Number(new URL(u).pathname.split('/')[2]);
  if (!recipeStub[id]) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify(recipeStub[id]), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const savedKey = config.spoonacularApiKey;
const testRecipeIds = [];
beforeEach(() => {
  calls = [];
  resetRecipes();
  config.spoonacularApiKey = 'test-key';
});
after(() => {
  globalThis.fetch = realFetch;
  config.spoonacularApiKey = savedKey;
});
onCleanup(async () => {
  if (testRecipeIds.length) await pool.query('DELETE FROM recipes WHERE spoonacular_id IN (?)', [testRecipeIds]);
});

// Spoonacular ids far outside the real range so test rows never collide with recipes the user planned.
let nextId = 900000000 + Math.floor(Math.random() * 1000000);
function stubRecipe(title, ingredients) {
  const id = nextId++;
  testRecipeIds.push(id);
  recipeStub[id] = {
    id, title, readyInMinutes: 20, servings: 2, image: `https://img/${id}.jpg`,
    extendedIngredients: ingredients.map(([name, amount, unitShort, aisle = 'Baking']) => ({
      name, nameClean: name, amount, unit: unitShort, aisle, measures: { metric: { amount, unitShort } },
    })),
  };
  return id;
}

const week = { start: '2026-12-07', end: '2026-12-13' };
const plan = (token, date, mealType, body) => request(`/meal-plans/${date}/${mealType}`, { method: 'PUT', token, body });
const addPantry = (token, name, quantity, unit) => request('/pantry', { method: 'POST', token, body: { name, quantity, unit } });
const addGrocery = (token, body) => request('/grocery', { method: 'POST', token, body });

// ---------- generation logic (pure) ----------

test('suggestions: missing, partly covered (compatible units summed), and fully covered', () => {
  const needs = [
    { name: 'flour', quantity: 250, unit: 'g', aisle: 'Baking' },
    { name: 'flour', quantity: 0.25, unit: 'kg', aisle: 'Baking' }, // same family: 500 g total
    { name: 'egg', quantity: 2, unit: '', aisle: 'Milk, Eggs, Other Dairy' },
    { name: 'milk', quantity: 2, unit: 'cups', aisle: 'Milk, Eggs, Other Dairy' }, // 473 ml
    { name: 'sugar', quantity: 1, unit: 'cup' },
    { name: 'sugar', quantity: 2, unit: 'cups' },
  ];
  const pantry = [{ name: 'All Purpose Flour', quantity: 300, unit: 'g' }, { name: 'Whole Milk', quantity: 1, unit: 'L' }];
  const out = Object.fromEntries(computeSuggestions(needs, pantry).map((s) => [s.key, s]));
  assert.deepEqual(Object.keys(out).sort(), ['egg', 'flour', 'sugar']); // milk covered by 1 L
  assert.equal(out.flour.quantity, 200);
  assert.equal(out.flour.unit, 'g');
  assert.equal(out.flour.needsReview, false);
  assert.match(out.flour.note, /need 500 g, you have 300 g/);
  assert.deepEqual([out.egg.quantity, out.egg.unit, out.egg.section], [2, 'pcs', 'Dairy']);
  assert.deepEqual([out.sugar.quantity, out.sugar.unit], [3, 'cup']); // keeps the recipe's unit
});

test('suggestions: never guess conversions; incomparable or unspecified amounts need confirmation', () => {
  const needs = [
    { name: 'flour', quantity: 2, unit: 'cups' }, // volume vs a 1 kg bag
    { name: 'garlic', quantity: 2, unit: 'cloves' }, // unknown unit vs pcs
    { name: 'salt', quantity: null, unit: '' }, // "to taste", none in pantry
    { name: 'pepper', quantity: null, unit: '' }, // "to taste", in pantry -> nothing
    { name: 'butter', quantity: 100, unit: 'g' },
    { name: 'butter', quantity: 2, unit: 'tbsp' }, // mass + volume of the same thing
  ];
  const pantry = [
    { name: 'Flour', quantity: 1, unit: 'kg' }, { name: 'Garlic', quantity: 1, unit: 'pcs' }, { name: 'Black Pepper', quantity: 1, unit: 'pcs' },
  ];
  const out = Object.fromEntries(computeSuggestions(needs, pantry).map((s) => [s.key, s]));
  assert.deepEqual(Object.keys(out).sort(), ['butter', 'flour', 'garlic', 'salt']);
  for (const k of ['butter', 'flour', 'garlic', 'salt']) assert.equal(out[k].needsReview, true, k);
  assert.deepEqual([out.flour.quantity, out.flour.unit], [2, 'cups']); // the recipe amount, not a guessed conversion
  assert.match(out.flour.note, /1 kg, which can't be compared/);
  assert.match(out.salt.note, /doesn't say how much/);
  assert.match(out.butter.note, /can't be added up/);

  // Same unknown unit on both sides can be compared: 3 cloves in the pantry cover 2.
  assert.deepEqual(computeSuggestions([{ name: 'garlic', quantity: 2, unit: 'cloves' }], [{ name: 'garlic', quantity: 3, unit: 'clove' }]), []);
});

// ---------- meal plans ----------

test('meal plan: assign, replace, list by week, remove; validated and saved in MySQL', async () => {
  const { token, user } = await registerUser();
  assert.equal((await plan(token, '2026-12-08', 'lunch', { title: 'Leftovers' })).status, 200);
  const replaced = await plan(token, '2026-12-08', 'lunch', { title: 'Soup' });
  assert.equal(replaced.body.meal.title, 'Soup');
  await plan(token, '2026-12-14', 'dinner', { title: 'Next week' });

  const res = await request(`/meal-plans?start=${week.start}&end=${week.end}`, { token });
  assert.deepEqual(res.body.meals.map((m) => [m.date, m.mealType, m.title, m.recipeId]), [['2026-12-08', 'lunch', 'Soup', null]]);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM meal_plans WHERE user_id = ? AND plan_date = ?', [user.id, '2026-12-08']);
  assert.equal(n, 1); // replaced, not duplicated

  assert.equal((await request('/meal-plans/2026-12-08/lunch', { method: 'DELETE', token })).status, 204);
  assert.equal((await request('/meal-plans/2026-12-08/lunch', { method: 'DELETE', token })).status, 404);

  assert.equal((await plan(token, '2026-02-30', 'lunch', { title: 'x' })).status, 400);
  assert.equal((await plan(token, '2026-12-08', 'brunch', { title: 'x' })).status, 400);
  assert.equal((await plan(token, '2026-12-08', 'lunch', {})).status, 400);
  assert.equal((await plan(token, '2026-12-08', 'lunch', { spoonacularId: -1 })).status, 400);
  assert.equal((await request('/meal-plans?start=2026-12-07', { token })).status, 400);
  assert.equal((await request('/meal-plans?start=2026-12-07&end=2027-06-01', { token })).status, 400);
  assert.equal((await request(`/meal-plans?start=${week.start}&end=${week.end}`)).status, 401);
});

test('meal plan: planning a Spoonacular recipe stores it with ingredients once, reused by other users', async () => {
  const alice = await registerUser('Alice');
  const bob = await registerUser('Bob');
  const id = stubRecipe('Pancakes', [['flour', 250, 'g'], ['egg', 2, '']]);

  const res = await plan(alice.token, '2026-12-07', 'breakfast', { spoonacularId: id });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.meal.title, res.body.meal.recipeId, res.body.meal.readyInMinutes], ['Pancakes', id, 20]);
  const [rows] = await pool.query(
    'SELECT ri.name, ri.quantity, ri.unit FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE r.spoonacular_id = ? ORDER BY ri.sort_order', [id],
  );
  assert.deepEqual(rows.map((r) => [r.name, r.quantity, r.unit]), [['flour', 250, 'g'], ['egg', 2, null]]);

  resetRecipes(); // even with the API cache cleared, the saved recipe is reused from MySQL
  await plan(bob.token, '2026-12-07', 'dinner', { spoonacularId: id });
  assert.equal(calls.length, 1);

  // Isolation: each user sees only their own plan, and can't delete someone else's meal.
  const aliceMeals = (await request(`/meal-plans?start=${week.start}&end=${week.end}`, { token: alice.token })).body.meals;
  assert.deepEqual(aliceMeals.map((m) => m.mealType), ['breakfast']);
  assert.equal((await request('/meal-plans/2026-12-07/breakfast', { method: 'DELETE', token: bob.token })).status, 404);
  assert.equal((await request(`/meal-plans?start=${week.start}&end=${week.end}`, { token: alice.token })).body.meals.length, 1);

  assert.equal((await plan(alice.token, '2026-12-08', 'lunch', { spoonacularId: 1 })).status, 404); // unknown recipe
});

// ---------- grocery: manual items ----------

test('grocery manual items: add with defaults, edit, tick (persisted), delete, validation, isolation', async () => {
  const { token } = await registerUser();
  const other = await registerUser();
  const created = await addGrocery(token, { name: '  Bananas ' });
  assert.equal(created.status, 201);
  const item = created.body.item;
  assert.deepEqual(
    { name: item.name, quantity: item.quantity, unit: item.unit, section: item.section, isChecked: item.isChecked, source: item.source },
    { name: 'Bananas', quantity: 1, unit: 'pcs', section: 'Other', isChecked: false, source: 'manual' },
  );

  const ticked = await request(`/grocery/${item.id}`, { method: 'PATCH', token, body: { isChecked: true } });
  assert.equal(ticked.body.item.isChecked, true);
  const reloaded = (await request('/grocery', { token })).body.items; // checkbox state comes back from MySQL
  assert.equal(reloaded.find((i) => i.id === item.id).isChecked, true);

  const edited = await request(`/grocery/${item.id}`, { method: 'PATCH', token, body: { name: 'Bananas', quantity: 6, section: 'Produce' } });
  assert.deepEqual([edited.body.item.quantity, edited.body.item.section, edited.body.item.isChecked], [6, 'Produce', true]);

  assert.equal((await addGrocery(token, { name: '' })).status, 400);
  assert.equal((await addGrocery(token, { name: 'Milk', quantity: 0 })).status, 400);
  assert.equal((await request(`/grocery/${item.id}`, { method: 'PATCH', token, body: {} })).status, 400);
  assert.equal((await request(`/grocery/${item.id}`, { method: 'PATCH', token, body: { isChecked: 'yes' } })).status, 400);
  assert.equal((await request(`/grocery/${item.id}`, { method: 'PATCH', token, body: { needsReview: true } })).status, 400);

  assert.equal((await request(`/grocery/${item.id}`, { method: 'PATCH', token: other.token, body: { isChecked: false } })).status, 404);
  assert.equal((await request(`/grocery/${item.id}`, { method: 'DELETE', token: other.token })).status, 404);
  assert.equal((await request('/grocery', { token: other.token })).body.items.length, 0);

  assert.equal((await request(`/grocery/${item.id}`, { method: 'DELETE', token })).status, 204);
  assert.equal((await request('/grocery', { token })).body.items.length, 0);
});

// ---------- grocery: generated items ----------

test('generate from plan: missing items added, pantry respected, manual items kept, no duplicates on regenerate', async () => {
  const { token } = await registerUser();
  const pancakes = stubRecipe('Pancakes', [
    ['flour', 250, 'g'], ['egg', 2, '', 'Milk, Eggs, Other Dairy'], ['milk', 240, 'ml', 'Milk, Eggs, Other Dairy'],
    ['butter', 2, 'Tbsps', 'Milk, Eggs, Other Dairy'], ['banana', 1, '', 'Produce'],
  ]);
  await plan(token, '2026-12-07', 'breakfast', { spoonacularId: pancakes });
  await plan(token, '2026-12-08', 'lunch', { title: 'Leftovers' }); // custom meal: no ingredients
  await addPantry(token, 'Flour', 100, 'g');
  await addPantry(token, 'Milk', 1, 'L');
  await addPantry(token, 'Butter', 1, 'pcs');
  await addGrocery(token, { name: 'Eggs', quantity: 12, unit: 'pcs', section: 'Dairy' }); // manual: must survive untouched

  const first = await request('/grocery/generate', { method: 'POST', token, body: week });
  assert.equal(first.status, 200);
  assert.deepEqual({ ...first.body, items: undefined }, {
    recipes: 1, added: 3, updated: 0, removed: 0, needsReview: 1, skipped: ['Egg'], items: undefined,
  });
  const byName = Object.fromEntries(first.body.items.map((i) => [i.name, i]));
  assert.deepEqual(Object.keys(byName).sort(), ['Banana', 'Butter', 'Eggs', 'Flour']); // milk covered, egg already listed
  assert.deepEqual([byName.Flour.quantity, byName.Flour.unit, byName.Flour.source, byName.Flour.needsReview], [150, 'g', 'meal_plan', false]);
  assert.equal(byName.Butter.needsReview, true); // tbsp vs pcs: user must confirm
  assert.deepEqual([byName.Eggs.quantity, byName.Eggs.source], [12, 'manual']);
  assert.equal(byName.Banana.section, 'Produce');

  const again = await request('/grocery/generate', { method: 'POST', token, body: week });
  assert.equal(again.body.added, 0);
  assert.equal(again.body.updated, 3);
  assert.equal(again.body.items.length, 4); // no duplicates

  // Confirming a suggestion and ticking one off: both survive regeneration after the plan changes.
  await request(`/grocery/${byName.Butter.id}`, { method: 'PATCH', token, body: { needsReview: false } });
  await request(`/grocery/${byName.Banana.id}`, { method: 'PATCH', token, body: { isChecked: true } });
  await request('/meal-plans/2026-12-07/breakfast', { method: 'DELETE', token });
  const cleared = await request('/grocery/generate', { method: 'POST', token, body: week });
  assert.equal(cleared.body.removed, 1); // only the unconfirmed, unticked Flour suggestion
  assert.deepEqual(cleared.body.items.map((i) => i.name).sort(), ['Banana', 'Butter', 'Eggs']);
  const butter = cleared.body.items.find((i) => i.name === 'Butter');
  assert.deepEqual([butter.needsReview, butter.source], [false, 'manual']);

  assert.equal((await request('/grocery/generate', { method: 'POST', token, body: {} })).status, 400);
});

test('generate from plan only uses this user\'s plan and pantry', async () => {
  const alice = await registerUser('Alice');
  const bob = await registerUser('Bob');
  const id = stubRecipe('Toast', [['bread', 2, 'slices']]);
  await plan(alice.token, '2026-12-09', 'breakfast', { spoonacularId: id });
  await addPantry(bob.token, 'Bread', 10, 'slices'); // Bob's bread must not cover Alice's need

  const a = await request('/grocery/generate', { method: 'POST', token: alice.token, body: week });
  assert.deepEqual(a.body.items.map((i) => [i.name, i.quantity, i.unit]), [['Bread', 2, 'slices']]);
  const b = await request('/grocery/generate', { method: 'POST', token: bob.token, body: week });
  assert.equal(b.body.items.length, 0);
});
