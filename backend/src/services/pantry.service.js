import { query } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';

// Every query is scoped by user_id, so users can only ever see or change their own rows.
const COLUMNS = 'id, name, category, quantity, unit, expiration_date AS expirationDate';

export function listItems(userId) {
  return query(
    `SELECT ${COLUMNS} FROM pantry_items WHERE user_id = ? ORDER BY expiration_date IS NULL, expiration_date, name`,
    [userId],
  );
}

async function getItem(userId, id) {
  const [item] = await query(`SELECT ${COLUMNS} FROM pantry_items WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!item) throw httpError(404, 'Pantry item not found.');
  return item;
}

export async function createItem(userId, { name, quantity, unit, category, expirationDate, barcode = null, brand = null }) {
  const result = await query(
    `INSERT INTO pantry_items (user_id, name, quantity, unit, category, expiration_date, barcode, brand, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, name, quantity, unit, category, expirationDate, barcode, brand, barcode ? 'barcode' : 'manual'],
  );
  return getItem(userId, result.insertId);
}

export async function updateItem(userId, id, { name, quantity, unit, category, expirationDate }) {
  await query(
    'UPDATE pantry_items SET name = ?, quantity = ?, unit = ?, category = ?, expiration_date = ? WHERE id = ? AND user_id = ?',
    [name, quantity, unit, category, expirationDate, id, userId],
  );
  return getItem(userId, id); // 404s if the id doesn't belong to this user
}

export async function deleteItem(userId, id) {
  const result = await query('DELETE FROM pantry_items WHERE id = ? AND user_id = ?', [id, userId]);
  if (result.affectedRows === 0) throw httpError(404, 'Pantry item not found.');
}
