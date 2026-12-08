import pool, { query } from '../db/pool.js';
import { httpError } from '../utils/httpError.js';
import { BASE_UNIT, nameKey, namesMatch, normUnit, toBase } from '../utils/ingredients.js';

// Every query is scoped by user_id.
const COLUMNS = 'id, name, quantity, unit, section, is_checked AS isChecked, needs_review AS needsReview, note, source';
const toItem = (r) => ({ ...r, isChecked: !!r.isChecked, needsReview: !!r.needsReview });

export async function listItems(userId) {
  const rows = await query(`SELECT ${COLUMNS} FROM grocery_items WHERE user_id = ? ORDER BY is_checked, section, name`, [userId]);
  return rows.map(toItem);
}

async function getItem(userId, id) {
  const [row] = await query(`SELECT ${COLUMNS} FROM grocery_items WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!row) throw httpError(404, 'Grocery item not found.');
  return toItem(row);
}

export async function createItem(userId, { name, quantity, unit, section }) {
  const result = await query(
    `INSERT INTO grocery_items (user_id, name, quantity, unit, section, source) VALUES (?, ?, ?, ?, ?, 'manual')`,
    [userId, name, quantity, unit, section],
  );
  return getItem(userId, result.insertId);
}

const FIELD_COLUMNS = { name: 'name', quantity: 'quantity', unit: 'unit', section: 'section', isChecked: 'is_checked' };

// Partial update. Editing details or confirming a suggestion makes the item the user's own (source 'manual'),
// so regenerating from the meal plan never overwrites it. Ticking the checkbox alone changes nothing else.
export async function updateItem(userId, id, changes) {
  const sets = [];
  const params = [];
  for (const [field, column] of Object.entries(FIELD_COLUMNS)) {
    if (changes[field] === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(field === 'isChecked' ? (changes[field] ? 1 : 0) : changes[field]);
  }
  if (['name', 'quantity', 'unit', 'section', 'needsReview'].some((f) => changes[f] !== undefined)) {
    sets.push("needs_review = 0, note = NULL, source = 'manual'");
  }
  const result = await query(`UPDATE grocery_items SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, [...params, id, userId]);
  if (!result.affectedRows) throw httpError(404, 'Grocery item not found.');
  return getItem(userId, id);
}

export async function deleteItem(userId, id) {
  const result = await query('DELETE FROM grocery_items WHERE id = ? AND user_id = ?', [id, userId]);
  if (!result.affectedRows) throw httpError(404, 'Grocery item not found.');
}

// ---------- generation from the meal plan ----------

const clip = (s) => s.slice(0, 255);
const fmt = (q, u) => `${Math.round(q * 100) / 100}${u ? ` ${u}` : ''}`;
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function sectionFor(aisle) {
  const a = String(aisle ?? '').toLowerCase();
  if (!a) return 'Other';
  if (a.includes('produce')) return 'Produce';
  if (/dairy|cheese|milk|egg/.test(a)) return 'Dairy';
  if (/meat|seafood/.test(a)) return 'Meat';
  return 'Pantry';
}

function suggestionFor(g, matches) {
  const base = { name: capital(g.name), key: g.key, section: sectionFor(g.aisle) };
  if (g.amount === 0) { // the recipe gives no amount, e.g. "salt to taste"
    if (matches.length) return null;
    return { ...base, quantity: 1, unit: 'pcs', needsReview: true, amountText: 'an unspecified amount',
      note: "The recipe doesn't say how much. Check the amount before buying." };
  }
  // Show amounts in the recipe's unit when every recipe used the same one (3 cups), else in g / ml / pcs.
  const show = (amount) => {
    if (g.family && g.units.size === 1 && g.factor !== 1) return [Math.ceil((amount / g.factor) * 100) / 100, g.unit];
    if (g.family) return [Math.ceil(amount), BASE_UNIT[g.family]];
    return [Math.ceil(amount * 100) / 100, g.unit];
  };
  const text = (amount) => fmt(...show(amount));
  let have = 0;
  const incomparable = [];
  for (const p of matches) {
    const pb = toBase(Number(p.quantity), p.unit);
    if (g.family && pb?.family === g.family) have += pb.amount;
    else if (!g.family && normUnit(p.unit) === normUnit(g.unit)) have += Number(p.quantity);
    else incomparable.push(fmt(Number(p.quantity), p.unit));
  }
  const missing = g.amount - have;
  if (missing <= 1e-9) return null; // pantry already covers it
  const [quantity, unit] = show(missing);
  const amountText = fmt(quantity, unit);
  if (incomparable.length) {
    // Never guess a conversion (e.g. cups of flour vs. a 1 kg bag): ask the user to confirm.
    return { ...base, quantity, unit, needsReview: true, amountText,
      note: clip(`Recipes need ${text(g.amount)}. Your pantry has ${incomparable.join(', ')}, which can't be compared reliably. Check before buying.`) };
  }
  return { ...base, quantity, unit, needsReview: false, amountText,
    note: have ? clip(`Recipes need ${text(g.amount)}, you have ${text(have)}.`) : null };
}

// needs: [{ name, quantity, unit, aisle }] from planned recipes; pantry: [{ name, quantity, unit }].
// Returns one suggestion per ingredient: { name, key, quantity, unit, section, needsReview, note }.
export function computeSuggestions(needs, pantry) {
  const groups = new Map(); // same ingredient + comparable unit family -> summed amount
  for (const n of needs) {
    const key = nameKey(n.name);
    if (!key) continue;
    const qty = Number(n.quantity) > 0 ? Number(n.quantity) : 0;
    const b = qty ? toBase(qty, n.unit) : null;
    const id = `${key}|${b ? b.family : qty ? `unit:${normUnit(n.unit)}` : 'none'}`;
    let g = groups.get(id);
    if (!g) {
      g = { key, name: n.name, family: b?.family ?? null, unit: n.unit ?? '', factor: b ? b.amount / qty : 1, units: new Set(), amount: 0, aisle: n.aisle };
      groups.set(id, g);
    }
    g.units.add(normUnit(n.unit));
    g.amount += b ? b.amount : qty;
  }

  const out = new Map();
  for (const g of groups.values()) {
    const s = suggestionFor(g, pantry.filter((p) => namesMatch(g.name, p.name)));
    if (!s) continue;
    const prev = out.get(g.key);
    if (!prev) out.set(g.key, s);
    else {
      // Same ingredient in units that can't be added up (e.g. cups and grams): one item for the user to check.
      out.set(g.key, { ...prev, needsReview: true, amountText: `${prev.amountText} + ${s.amountText}`,
        note: clip(`Needed in amounts that can't be added up: ${prev.amountText} and ${s.amountText}. Check how much to buy.`) });
    }
  }
  return [...out.values()];
}

// Replaces this user's unchecked generated items with fresh suggestions for the planned recipes in [start, end].
// Manual items and purchased (checked) items are never changed, and block a duplicate suggestion with the same name.
export async function generateFromPlan(userId, { start, end }) {
  const needs = await query(
    `SELECT mp.recipe_id AS recipeId, ri.name, ri.quantity, ri.unit, ri.aisle
       FROM meal_plans mp JOIN recipe_ingredients ri ON ri.recipe_id = mp.recipe_id
      WHERE mp.user_id = ? AND mp.plan_date BETWEEN ? AND ?`,
    [userId, start, end],
  );
  const pantry = await query(
    `SELECT name, quantity, unit FROM pantry_items
      WHERE user_id = ? AND quantity > 0 AND (expiration_date IS NULL OR expiration_date >= CURDATE())`,
    [userId],
  );
  const suggestions = computeSuggestions(needs, pantry);
  const summary = { recipes: new Set(needs.map((n) => n.recipeId)).size, added: 0, updated: 0, removed: 0, needsReview: 0, skipped: [] };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute(
      'SELECT id, name, source, is_checked AS isChecked FROM grocery_items WHERE user_id = ? FOR UPDATE', [userId],
    );
    const keep = new Set(existing.filter((e) => e.source === 'manual' || e.isChecked).map((e) => nameKey(e.name)));
    const stale = new Map(existing.filter((e) => e.source === 'meal_plan' && !e.isChecked).map((e) => [nameKey(e.name), e.id]));

    for (const s of suggestions) {
      if (keep.has(s.key)) {
        summary.skipped.push(s.name);
        continue;
      }
      const values = [s.name, s.quantity, s.unit, s.section, s.needsReview ? 1 : 0, s.note];
      const id = stale.get(s.key);
      if (id) {
        await conn.execute(
          'UPDATE grocery_items SET name = ?, quantity = ?, unit = ?, section = ?, needs_review = ?, note = ? WHERE id = ? AND user_id = ?',
          [...values, id, userId],
        );
        stale.delete(s.key);
        summary.updated++;
      } else {
        await conn.execute(
          `INSERT INTO grocery_items (user_id, name, quantity, unit, section, needs_review, note, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'meal_plan')`,
          [userId, ...values],
        );
        summary.added++;
      }
      if (s.needsReview) summary.needsReview++;
    }
    for (const id of stale.values()) { // generated earlier but no longer needed by the plan
      await conn.execute('DELETE FROM grocery_items WHERE id = ? AND user_id = ?', [id, userId]);
      summary.removed++;
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  return { ...summary, items: await listItems(userId) };
}
