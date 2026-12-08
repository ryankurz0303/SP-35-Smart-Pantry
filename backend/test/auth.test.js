import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, newEmail, registerUser } from './helpers.js';
import pool from '../src/db/pool.js';

test('registration creates a user, returns a token, and stores only a password hash', async () => {
  const email = newEmail();
  const res = await request('/auth/register', {
    method: 'POST',
    body: { name: 'Alex', email: email.toUpperCase(), password: 'supersecret1' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, email); // normalised to lower case
  assert.equal(res.body.user.name, 'Alex');
  assert.ok(res.body.token.length >= 40);
  assert.equal(res.body.user.password_hash, undefined);

  const [[row]] = await pool.query('SELECT password_hash FROM users WHERE email = ?', [email]);
  assert.match(row.password_hash, /^scrypt\$/);
  assert.ok(!row.password_hash.includes('supersecret1'));

  const [[session]] = await pool.query(
    'SELECT token_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = ?',
    [email],
  );
  assert.notEqual(session.token_hash, res.body.token); // token stored hashed
});

test('registration validates input and rejects duplicate emails', async () => {
  const bad = await request('/auth/register', { method: 'POST', body: { name: '', email: 'nope', password: 'short' } });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error.message, /Name is required/);
  assert.match(bad.body.error.message, /valid email/);
  assert.match(bad.body.error.message, /8-128/);

  const { email } = await registerUser();
  const dup = await request('/auth/register', { method: 'POST', body: { name: 'B', email, password: 'another-pass1' } });
  assert.equal(dup.status, 409);
});

test('invalid credentials are rejected with a generic message', async () => {
  const { email } = await registerUser();
  const wrongPassword = await request('/auth/login', { method: 'POST', body: { email, password: 'wrong-password' } });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.body.error.message, 'Invalid email or password.');

  const unknownEmail = await request('/auth/login', { method: 'POST', body: { email: newEmail(), password: 'whatever123' } });
  assert.equal(unknownEmail.status, 401);
  assert.equal(unknownEmail.body.error.message, 'Invalid email or password.');

  const missing = await request('/auth/login', { method: 'POST', body: {} });
  assert.equal(missing.status, 400);
});

test('successful login returns a working token', async () => {
  const { email, password } = await registerUser('Sam');
  const res = await request('/auth/login', { method: 'POST', body: { email: ` ${email.toUpperCase()} `, password } });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.name, 'Sam');

  const me = await request('/auth/me', { token: res.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, email);
});

test('session survives an app restart (same token still valid on a fresh request)', async () => {
  const { token, email } = await registerUser();
  // The app persists the token in SecureStore; after a restart it only has that token.
  const restored = await request('/auth/me', { token });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.user.email, email);
});

test('logout revokes the token on the server', async () => {
  const { token } = await registerUser();
  const out = await request('/auth/logout', { method: 'POST', token });
  assert.equal(out.status, 204);

  const after = await request('/auth/me', { token });
  assert.equal(after.status, 401);
  const pantry = await request('/pantry', { token });
  assert.equal(pantry.status, 401);
});

test('protected endpoints reject missing or forged tokens', async () => {
  assert.equal((await request('/auth/me')).status, 401);
  assert.equal((await request('/pantry', { token: 'forged-token' })).status, 401);
  assert.equal((await request('/dashboard', { token: 'forged-token' })).status, 401);
});
