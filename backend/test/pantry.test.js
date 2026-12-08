import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, registerUser } from './helpers.js';
import pool from '../src/db/pool.js';

const milk = { name: 'Whole Milk', quantity: 1.5, unit: 'L', category: 'Dairy', expirationDate: '2026-10-25' };

test('pantry CRUD for the signed-in user', async () => {
  const { token } = await registerUser();

  const empty = await request('/pantry', { token });
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.items, []);

  const created = await request('/pantry', { method: 'POST', token, body: milk });
  assert.equal(created.status, 201);
  assert.deepEqual({ ...created.body.item, id: undefined }, { ...milk, id: undefined });

  const rice = await request('/pantry', { method: 'POST', token, body: { name: 'Rice', quantity: '2', unit: 'kg', category: 'Grains', expirationDate: '' } });
  assert.equal(rice.status, 201);
  assert.equal(rice.body.item.quantity, 2);
  assert.equal(rice.body.item.expirationDate, null);

  const listed = await request('/pantry', { token });
  assert.deepEqual(listed.body.items.map((i) => i.name), ['Whole Milk', 'Rice']); // dated items first

  const id = created.body.item.id;
  const updated = await request(`/pantry/${id}`, { method: 'PUT', token, body: { ...milk, quantity: 0.5, expirationDate: null } });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.item.quantity, 0.5);
  assert.equal(updated.body.item.expirationDate, null);

  assert.equal((await request(`/pantry/${id}`, { method: 'DELETE', token })).status, 204);
  assert.equal((await request(`/pantry/${id}`, { method: 'DELETE', token })).status, 404);
  assert.equal((await request('/pantry', { token })).body.items.length, 1);
});

test('pantry validation', async () => {
  const { token } = await registerUser();
  const bad = await request('/pantry', {
    method: 'POST',
    token,
    body: { name: ' ', quantity: -1, unit: '', expirationDate: '2026-02-30' },
  });
  assert.equal(bad.status, 400);
  for (const msg of [/Name is required/, /Quantity/, /Unit is required/, /Expiration date/]) {
    assert.match(bad.body.error.message, msg);
  }
  assert.equal((await request('/pantry/abc', { method: 'PUT', token, body: milk })).status, 404);
});

test("users cannot see or change each other's pantry items", async () => {
  const alice = await registerUser('Alice');
  const bob = await registerUser('Bob');
  const { body } = await request('/pantry', { method: 'POST', token: alice.token, body: milk });
  const id = body.item.id;

  assert.deepEqual((await request('/pantry', { token: bob.token })).body.items, []);
  assert.equal((await request(`/pantry/${id}`, { method: 'PUT', token: bob.token, body: { ...milk, name: 'Hacked' } })).status, 404);
  assert.equal((await request(`/pantry/${id}`, { method: 'DELETE', token: bob.token })).status, 404);

  const aliceItems = (await request('/pantry', { token: alice.token })).body.items;
  assert.equal(aliceItems.length, 1);
  assert.equal(aliceItems[0].name, 'Whole Milk');
});

test('dashboard returns counts, expiring items and the given day\'s meals for this user only', async () => {
  const { token, user } = await registerUser('Dana');
  const other = await registerUser('Other');
  const today = '2026-10-23';

  for (const [name, expirationDate] of [['Expired yogurt', '2026-10-20'], ['Milk', '2026-10-25'], ['Rice', '2027-06-01'], ['Salt', null]]) {
    await request('/pantry', { method: 'POST', token, body: { name, quantity: 1, unit: 'pcs', expirationDate } });
  }
  await request('/pantry', { method: 'POST', token: other.token, body: { name: 'Not mine', quantity: 1, unit: 'pcs', expirationDate: today } });

  // Grocery and meal plan endpoints don't exist yet, so seed those tables directly.
  await pool.query(
    'INSERT INTO grocery_items (user_id, name, is_checked) VALUES (?, ?, FALSE), (?, ?, TRUE)',
    [user.id, 'Eggs', user.id, 'Bread'],
  );
  await pool.query(
    `INSERT INTO meal_plans (user_id, plan_date, meal_type, title)
     VALUES (?, ?, 'dinner', 'Pasta'), (?, ?, 'breakfast', 'Oats'), (?, '2026-10-24', 'lunch', 'Tomorrow')`,
    [user.id, today, user.id, today, user.id],
  );

  const res = await request(`/dashboard?date=${today}`, { token });
  assert.equal(res.status, 200);
  assert.equal(res.body.pantryCount, 4);
  assert.equal(res.body.expiringCount, 2);
  assert.deepEqual(res.body.expiringItems.map((i) => i.name), ['Expired yogurt', 'Milk']);
  assert.equal(res.body.uncheckedGroceryCount, 1);
  assert.deepEqual(res.body.todaysMeals.map((m) => [m.mealType, m.title]), [['breakfast', 'Oats'], ['dinner', 'Pasta']]);

  assert.equal((await request('/dashboard?date=2026-13-01', { token })).status, 400);
});

test('dashboard expiring window: yesterday, today, tomorrow and +3 days count; +4 days and no date do not', async () => {
  const { token } = await registerUser();
  const items = [
    ['No date', null], ['In four days', '2026-12-11'], ['In three days', '2026-12-10'],
    ['Tomorrow', '2026-12-08'], ['Today', '2026-12-07'], ['Yesterday', '2026-12-06'],
  ];
  for (const [name, expirationDate] of items) {
    await request('/pantry', { method: 'POST', token, body: { name, quantity: 1, unit: 'pcs', expirationDate } });
  }
  const { body } = await request('/dashboard?date=2026-12-07', { token });
  assert.equal(body.expiringCount, 4);
  assert.deepEqual(body.expiringItems.map((i) => i.name), ['Yesterday', 'Today', 'Tomorrow', 'In three days']);
  // Changing the date the app sends recalculates: the next day, "Today" has expired and "In four days" is in the window.
  const next = await request('/dashboard?date=2026-12-08', { token });
  assert.deepEqual(next.body.expiringItems.map((i) => i.name), ['Yesterday', 'Today', 'Tomorrow', 'In three days', 'In four days']);
});
