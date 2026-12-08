// Applies db/migrations/*.sql in filename order, recording each in schema_migrations.
// Usage: npm run db:migrate
import { readdir, readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import config from '../src/config/index.js';

const dir = new URL('./migrations/', import.meta.url);
// eslint-disable-next-line no-unused-vars -- connectionLimit is a pool option, not valid for a single connection
const { database, connectionLimit, ...connOptions } = config.db;

let conn;

try {
  // multipleStatements is enabled only on this one-off trusted connection, never on the app pool.
  conn = await mysql.createConnection({ ...connOptions, multipleStatements: true });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
    [database],
  );
  await conn.changeUser({ database });
  await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) NOT NULL PRIMARY KEY,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`skip     ${file}`);
      continue;
    }
    // MySQL DDL auto-commits, so a failed migration isn't rolled back; migrations use IF NOT EXISTS to be re-runnable.
    await conn.query(await readFile(new URL(file, dir), 'utf8'));
    await conn.execute('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    console.log(`applied  ${file}`);
  }
  console.log(`Database "${database}" is up to date.`);
} catch (err) {
  console.error(`Migration failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await conn?.end();
}
