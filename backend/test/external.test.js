// Barcode lookup (Open Food Facts) and Recipe Finder (Spoonacular) with the external APIs stubbed,
// so tests are deterministic and spend no real quota. Requests to our own test server go through untouched.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { request, registerUser } from './helpers.js';
import pool from '../src/db/pool.js';
import config from '../src/config/index.js';
import { normalizeBarcode } from '../src/utils/validate.js';
import { toPantryProduct, _resetForTests as resetOff } from '../src/services/openFoodFacts.service.js';
import { pantryHas, _resetForTests as resetRecipes } from '../src/services/spoonacular.service.js';

const realFetch = globalThis.fetch;
let calls = [];
let respond = () => { throw new Error('unexpected external call'); };
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1')) return realFetch(url, opts);
  calls.push({ url: u, headers: opts?.headers ?? {} });
  return respond(u);
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const savedKey = config.spoonacularApiKey;
beforeEach(() => {
  calls = [];
  resetOff();
  resetRecipes();
  config.spoonacularApiKey = 'test-key';
});
after(() => {
  globalThis.fetch = realFetch;
  config.spoonacularApiKey = savedKey;
});

const addItem = (token, name, extra = {}) =>
  request('/pantry', { method: 'POST', token, body: { name, quantity: 1, unit: 'pcs', ...extra } });

// ---------- barcodes ----------

test('barcode validation: EAN-13, UPC-A, EAN-8, UPC-E (expanded) and bad check digits', () => {
  assert.equal(normalizeBarcode('4006381333931'), '4006381333931');
  assert.equal(normalizeBarcode('036000291452'), '036000291452');
  assert.equal(normalizeBarcode('96385074'), '96385074');
  assert.equal(normalizeBarcode('04252614'), '042100005264'); // UPC-E -> UPC-A
  assert.equal(normalizeBarcode('4006381333932'), null);
  assert.equal(normalizeBarcode('12345'), null);
  assert.equal(normalizeBarcode('abc'), null);
});

test('OFF product mapping keeps missing data empty and never sets an expiration date', () => {
  const full = toPantryProduct('3017620422003', {
    product_name: ' Nutella ', brands: 'Ferrero, Nutella', quantity: '400 g',
    product_quantity: '400', product_quantity_unit: 'g', categories_tags: ['en:spreads', 'en:breakfasts'],
  });
  assert.deepEqual(full, {
    barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero', quantity: 400, unit: 'g', packageSize: '400 g', category: null,
  });
  assert.equal(toPantryProduct('1', { categories_tags: ['en:dairies', 'en:milks'] }).category, 'Dairy');
  const empty = toPantryProduct('96385074', {});
  assert.deepEqual(empty, { barcode: '96385074', name: null, brand: null, quantity: null, unit: null, packageSize: null, category: null });
  assert.ok(!('expirationDate' in full));
});

test('product lookup: found product, sent with the required User-Agent to the v3 API', async () => {
  const { token } = await registerUser();
  respond = () => json(200, { status: 'success', product: { product_name: 'Whole Milk', product_quantity: 1000, product_quantity_unit: 'ml', categories_tags: ['en:milks'] } });
  const res = await request('/products/4006381333931', { token });
  assert.equal(res.status, 200);
  assert.equal(res.body.found, true);
  assert.equal(res.body.product.name, 'Whole Milk');
  assert.equal(res.body.product.category, 'Dairy');
  assert.match(calls[0].url, /\/api\/v3\/product\/4006381333931\?fields=/);
  assert.equal(calls[0].headers['User-Agent'], config.offUserAgent);

  await request('/products/4006381333931', { token }); // cached: no second external call
  assert.equal(calls.length, 1);
});

test('product lookup: unknown barcode, invalid barcode, timeout, network failure, auth', async () => {
  const { token } = await registerUser();
  respond = () => json(404, { status: 'failure', result: { id: 'product_not_found' } });
  assert.deepEqual((await request('/products/96385074', { token })).body, { found: false, barcode: '96385074' });

  assert.equal((await request('/products/123', { token })).status, 400);
  assert.equal(calls.length, 1); // invalid codes never reach OFF

  respond = () => { throw new DOMException('timed out', 'TimeoutError'); };
  assert.equal((await request('/products/036000291452', { token })).status, 504);
  respond = () => { throw new TypeError('fetch failed'); };
  const down = await request('/products/4006381333931', { token });
  assert.equal(down.status, 502);
  assert.match(down.body.error.message, /Couldn't reach Open Food Facts/);
  respond = () => json(503, {});
  assert.equal((await request('/products/4006381333931', { token })).status, 503);

  assert.equal((await request('/products/4006381333931')).status, 401);
});

test('a confirmed scanned product is saved to this user\'s pantry with its barcode', async () => {
  const { token, user } = await registerUser();
  const res = await addItem(token, 'Nutella', { barcode: '4006381333931', brand: 'Ferrero', unit: 'g', quantity: 400 });
  assert.equal(res.status, 201);
  const [row] = await pool.query('SELECT user_id, barcode, brand, source, expiration_date FROM pantry_items WHERE id = ?', [res.body.item.id]);
  assert.deepEqual({ ...row[0] }, { user_id: user.id, barcode: '4006381333931', brand: 'Ferrero', source: 'barcode', expiration_date: null });
  assert.equal((await addItem(token, 'Bad', { barcode: '4006381333932' })).status, 400);
});

// ---------- recipes ----------

test('ingredient matching works on whole words', () => {
  assert.ok(pantryHas('milk', ['whole milk']));
  assert.ok(pantryHas('chicken breasts', ['chicken']));
  assert.ok(pantryHas('Eggs', ['egg']));
  assert.ok(!pantryHas('unsalted butter', ['salt']));
  assert.ok(!pantryHas('', ['salt']));
});

test('recipes: empty pantry returns no results without calling Spoonacular', async () => {
  const { token } = await registerUser();
  const res = await request('/recipes', { token });
  assert.equal(res.status, 200);
  assert.equal(res.body.pantryEmpty, true);
  assert.equal(calls.length, 0);
});

test('recipes from pantry: one upstream call, key in header only, Load More served from cache', async () => {
  const { token } = await registerUser();
  await addItem(token, 'Chicken');
  await addItem(token, 'Old Rice', { expirationDate: '2020-01-01' }); // expired: not used for search
  await addItem(token, 'Empty Jar', { quantity: 0 }); // out of stock: not used
  const results = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1, title: `Recipe ${i + 1}`, image: i === 0 ? null : `https://img/${i}.jpg`, usedIngredientCount: 1, missedIngredientCount: i,
  }));
  respond = () => json(200, results);

  const first = await request('/recipes', { token });
  assert.equal(first.status, 200);
  assert.equal(first.body.recipes.length, 10);
  assert.equal(first.body.nextOffset, 10);
  assert.deepEqual(first.body.recipes[0], {
    id: 1, title: 'Recipe 1', image: null, readyInMinutes: null, calories: null, usedIngredientCount: 1, missedIngredientCount: 0,
  });
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, '/recipes/findByIngredients');
  assert.equal(url.searchParams.get('ingredients'), 'chicken');
  assert.equal(url.searchParams.get('apiKey'), null);
  assert.equal(calls[0].headers['x-api-key'], 'test-key');

  const third = await request('/recipes?offset=20', { token });
  assert.equal(third.body.recipes.length, 5);
  assert.equal(third.body.nextOffset, null);
  assert.equal(calls.length, 1); // paging cost no extra quota
  assert.ok(!JSON.stringify(first.body).includes('test-key'));
});

test('recipe search with filter uses complexSearch with offset and counts pantry matches', async () => {
  const { token } = await registerUser();
  await addItem(token, 'Whole Milk');
  respond = () => json(200, {
    totalResults: 12, offset: 0, number: 10,
    results: [{ id: 7, title: 'Pancakes', readyInMinutes: 15, missedIngredients: [{ name: 'milk' }, { name: 'flour' }], usedIngredients: [] }],
  });
  const res = await request('/recipes?q=pancakes&filter=vegetarian&offset=0', { token });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.recipes[0], {
    id: 7, title: 'Pancakes', image: null, readyInMinutes: 15, calories: null, usedIngredientCount: 1, missedIngredientCount: 1,
  });
  assert.equal(res.body.nextOffset, 10);
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, '/recipes/complexSearch');
  assert.equal(url.searchParams.get('query'), 'pancakes');
  assert.equal(url.searchParams.get('diet'), 'vegetarian');
  assert.equal(url.searchParams.get('offset'), '0');

  assert.equal((await request('/recipes?filter=nope', { token })).status, 400);
  assert.equal((await request('/recipes?offset=-1', { token })).status, 400);
});

test('recipe details: ingredients, steps (with HTML fallback) and missing fields', async () => {
  const { token } = await registerUser();
  await addItem(token, 'Eggs');
  respond = () => json(200, {
    id: 5, title: 'Omelette', extendedIngredients: [{ name: 'eggs', original: '2 eggs' }, { name: 'chives', original: '1 tbsp chives' }],
    analyzedInstructions: [], instructions: '<ol><li>Beat eggs.</li><li>Cook.</li></ol>',
  });
  const res = await request('/recipes/5', { token });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.recipe, {
    id: 5, title: 'Omelette', image: null, readyInMinutes: null, servings: null, sourceName: null, sourceUrl: null,
    ingredients: [{ text: '2 eggs', have: true }, { text: '1 tbsp chives', have: false }],
    steps: ['Beat eggs.', 'Cook.'], usedIngredientCount: 1, missedIngredientCount: 1,
  });
  await request('/recipes/5', { token });
  assert.equal(calls.length, 1); // details cached
  assert.equal((await request('/recipes/abc', { token })).status, 404);
});

test('recipes: quota exhausted, rate limited, timeout and missing server key give clear errors', async () => {
  const { token } = await registerUser();
  await addItem(token, 'Tomato');

  respond = () => json(402, { message: 'Your daily points limit of 150 has been reached.' });
  const quota = await request('/recipes', { token });
  assert.equal(quota.status, 503);
  assert.match(quota.body.error.message, /limit has been reached/);

  respond = () => json(429, {});
  assert.equal((await request('/recipes', { token })).status, 429);
  respond = () => { throw new DOMException('timed out', 'TimeoutError'); };
  assert.equal((await request('/recipes', { token })).status, 504);

  config.spoonacularApiKey = '';
  const before = calls.length;
  const noKey = await request('/recipes', { token });
  assert.equal(noKey.status, 503);
  assert.match(noKey.body.error.message, /not set up/);
  assert.equal(calls.length, before);
});
