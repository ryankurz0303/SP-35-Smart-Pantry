// Creates a fictional demo account with sample pantry, grocery and meal plan data for local development.
// Usage: npm run db:seed   (run db:migrate first; safe to re-run: the demo account is recreated each time)
// Sign in with demo@example.com and the SEED_DEMO_PASSWORD you set in backend/.env.
import pool, { query } from '../src/db/pool.js';
import config from '../src/config/index.js';
import { hashPassword } from '../src/utils/password.js';

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD;

// Local calendar date `offset` days from today, as YYYY-MM-DD.
function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// [name, category, quantity, unit, expires in N days (null = no date)]
const pantry = [
  ['Whole Milk', 'Dairy', 1, 'L', 2],
  ['Greek Yogurt', 'Dairy', 4, 'pcs', -1],
  ['Cheddar Cheese', 'Dairy', 200, 'g', 14],
  ['Eggs', 'Dairy', 6, 'pcs', 10],
  ['Chicken Breast', 'Meat', 500, 'g', 1],
  ['Spinach', 'Produce', 150, 'g', 0],
  ['Tomatoes', 'Produce', 4, 'pcs', 5],
  ['Bananas', 'Produce', 5, 'pcs', 3],
  ['Rice', 'Grains', 1, 'kg', null],
  ['Pasta', 'Grains', 500, 'g', null],
  ['Olive Oil', 'Other', 500, 'ml', null],
];
// [name, quantity, unit, section, purchased]
const grocery = [
  ['Bread', 1, 'pcs', 'Pantry', false],
  ['Onions', 3, 'pcs', 'Produce', false],
  ['Butter', 250, 'g', 'Dairy', true],
];
// [day offset, meal type, title] (custom meals; recipes from Spoonacular can be added in the app)
const meals = [
  [0, 'breakfast', 'Yogurt and Bananas'],
  [0, 'dinner', 'Chicken and Rice'],
  [1, 'lunch', 'Spinach Omelette'],
];

if (config.isProduction) {
  console.error('Refusing to add demo data when NODE_ENV=production.');
  process.exit(1);
}
// Same length rule as sign-up (src/utils/validate.js), so the demo account can sign in.
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8 || DEMO_PASSWORD.length > 128) {
  console.error('Set SEED_DEMO_PASSWORD (8-128 characters) in backend/.env before seeding.');
  process.exit(1);
}

try {
  // ON DELETE CASCADE removes the previous demo account's data; no other account is touched.
  await query('DELETE FROM users WHERE email = ?', [DEMO_EMAIL]);
  const { insertId: userId } = await query(
    'INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)',
    [DEMO_EMAIL, await hashPassword(DEMO_PASSWORD), 'Demo User'],
  );
  for (const [name, category, quantity, unit, expires] of pantry) {
    await query(
      'INSERT INTO pantry_items (user_id, name, category, quantity, unit, expiration_date) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, name, category, quantity, unit, expires === null ? null : day(expires)],
    );
  }
  for (const [name, quantity, unit, section, purchased] of grocery) {
    await query(
      'INSERT INTO grocery_items (user_id, name, quantity, unit, section, is_checked) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, name, quantity, unit, section, purchased ? 1 : 0],
    );
  }
  for (const [offset, mealType, title] of meals) {
    await query('INSERT INTO meal_plans (user_id, plan_date, meal_type, title) VALUES (?, ?, ?, ?)', [userId, day(offset), mealType, title]);
  }
  console.log(`Demo account ready: ${DEMO_EMAIL} (${pantry.length} pantry items, ${grocery.length} grocery items, ${meals.length} meals).`);
} catch (err) {
  console.error(`Seeding failed: ${err.message}. Did you run npm run db:migrate?`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
