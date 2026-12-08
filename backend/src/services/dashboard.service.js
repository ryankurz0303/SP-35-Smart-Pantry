import { query } from '../db/pool.js';

const EXPIRING_WITHIN_DAYS = 3;

// `date` is the caller's local calendar date (YYYY-MM-DD), so "today" matches the phone, not the server's time zone.
export async function getDashboard(userId, date) {
  const [[{ pantryCount }], expiring, [{ uncheckedGroceryCount }], todaysMeals] = await Promise.all([
    query('SELECT COUNT(*) AS pantryCount FROM pantry_items WHERE user_id = ?', [userId]),
    query(
      `SELECT id, name, expiration_date AS expirationDate FROM pantry_items
        WHERE user_id = ? AND expiration_date IS NOT NULL
          AND expiration_date <= DATE_ADD(?, INTERVAL ${EXPIRING_WITHIN_DAYS} DAY)
        ORDER BY expiration_date, name`,
      [userId, date],
    ),
    query('SELECT COUNT(*) AS uncheckedGroceryCount FROM grocery_items WHERE user_id = ? AND is_checked = FALSE', [userId]),
    query(
      `SELECT id, meal_type AS mealType, title FROM meal_plans
        WHERE user_id = ? AND plan_date = ?
        ORDER BY FIELD(meal_type, 'breakfast', 'lunch', 'dinner', 'snack'), id`,
      [userId, date],
    ),
  ]);

  return {
    date,
    pantryCount,
    expiringCount: expiring.length,
    expiringItems: expiring.slice(0, 5),
    uncheckedGroceryCount,
    todaysMeals,
  };
}
