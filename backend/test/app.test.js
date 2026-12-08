import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import pool from '../src/db/pool.js';

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await pool.end();
});

test('GET /api/health returns ok and reports database state', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.ok(['up', 'down'].includes(body.database));
});

test('unknown route returns JSON 404', async () => {
  const res = await fetch(`${base}/api/nope`);
  assert.equal(res.status, 404);
  assert.match((await res.json()).error.message, /not found/i);
});

test('malformed JSON body returns 400', async () => {
  const res = await fetch(`${base}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(res.status, 400);
});

test('CORS allows Expo web origin and blocks others', async () => {
  const ok = await fetch(`${base}/api/health`, { headers: { Origin: 'http://localhost:8081' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:8081');
  const bad = await fetch(`${base}/api/health`, { headers: { Origin: 'http://evil.example' } });
  assert.equal(bad.status, 403);
});

test('CORS allows the web build served by this server (same origin, e.g. via a tunnel)', async () => {
  const res = await fetch(`${base}/api/health`, { method: 'GET', headers: { Origin: base } });
  assert.equal(res.status, 200);
  const spoofed = await fetch(`${base}/api/health`, { headers: { Origin: 'not a url' } });
  assert.equal(spoofed.status, 403);
});
