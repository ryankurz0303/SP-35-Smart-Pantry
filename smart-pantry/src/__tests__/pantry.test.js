jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null })); // icon fonts aren't needed for logic tests

import { validatePantryForm } from '../components/PantryItemForm';
import { daysUntil, isValidISODate, todayISO } from '../dates';

const valid = { name: ' Milk ', quantity: '1,5', unit: ' L ', category: 'Dairy', expirationDate: '' };

test('pantry form: valid input is trimmed and converted for the API', () => {
  expect(validatePantryForm(valid)).toEqual({
    value: { name: 'Milk', quantity: 1.5, unit: 'L', category: 'Dairy', expirationDate: null },
  });
});

test('pantry form: reports each invalid field', () => {
  const { errors } = validatePantryForm({ name: '', quantity: '-2', unit: '', category: 'Other', expirationDate: '2026-02-30' });
  expect(Object.keys(errors).sort()).toEqual(['expirationDate', 'name', 'quantity', 'unit']);
  expect(validatePantryForm({ ...valid, quantity: 'abc' }).errors.quantity).toBeDefined();
});

test('dates use the local calendar day', () => {
  const now = new Date(2026, 9, 23, 23, 30); // 11:30 pm local
  expect(todayISO(now)).toBe('2026-10-23');
  expect(daysUntil('2026-10-23', now)).toBe(0);
  expect(daysUntil('2026-10-26', now)).toBe(3);
  expect(daysUntil('2026-10-22', now)).toBe(-1);
  expect(daysUntil(null, now)).toBeNull();
  expect(isValidISODate('2028-02-29')).toBe(true);
  expect(isValidISODate('2026-02-29')).toBe(false);
});
