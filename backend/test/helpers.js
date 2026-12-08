// Shared setup for integration tests. Needs MySQL running with migrations applied (npm run db:migrate).
import { before, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import app from '../src/app.js';
import pool from '../src/db/pool.js';

let server;
let base;
const emails = [];
const cleanups = [];

// Extra DB cleanup for a test file; runs before the shared pool is closed.
export const onCleanup = (fn) => cleanups.push(fn);

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.close();
  for (const fn of cleanups) await fn();
  // ON DELETE CASCADE removes the test users' sessions, pantry items, etc.
  if (emails.length) await pool.query('DELETE FROM users WHERE email IN (?)', [emails]);
  await pool.end();
});

export async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

export function newEmail() {
  const email = `test-${randomUUID()}@example.test`;
  emails.push(email);
  return email;
}

export async function registerUser(name = 'Test User') {
  const email = newEmail();
  const password = 'correct-horse-9';
  const res = await request('/auth/register', { method: 'POST', body: { name, email, password } });
  return { ...res.body, email, password };
}
