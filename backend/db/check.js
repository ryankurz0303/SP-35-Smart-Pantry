// Verifies the backend can reach MySQL with the .env credentials and lists the app tables.
// Usage: npm run db:check
import pool, { query } from '../src/db/pool.js';
import config from '../src/config/index.js';

const expected = ['users', 'pantry_items', 'recipes', 'recipe_ingredients', 'saved_recipes', 'meal_plans', 'grocery_items', 'sessions'];

try {
  const [{ version, db }] = await query('SELECT VERSION() AS version, DATABASE() AS db');
  console.log(`Connected to MySQL ${version} as ${config.db.user}@${config.db.host}:${config.db.port}, database "${db}"`);

  const rows = await query(
    'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
    [config.db.database],
  );
  const found = new Set(rows.map((r) => r.name));
  for (const t of expected) console.log(`${found.has(t) ? 'OK     ' : 'MISSING'} ${t}`);

  if (expected.some((t) => !found.has(t))) {
    console.log('\nSome tables are missing. Run: npm run db:migrate');
    process.exitCode = 1;
  }
} catch (err) {
  console.error(`Database connection failed: ${err.code || ''} ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
