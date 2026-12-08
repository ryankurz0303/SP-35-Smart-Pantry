jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { daysUntil, expiryStatus, expirySummary, sortByExpiry } from '../dates';
import { expiryStyle } from '../ui';

const today = '2026-12-07';
const items = [
  { id: 1, name: 'Rice', expirationDate: '2027-03-01' },
  { id: 2, name: 'Salt', expirationDate: null },
  { id: 3, name: 'Yogurt', expirationDate: '2026-12-10' }, // three days away
  { id: 4, name: 'Milk', expirationDate: '2026-12-07' }, // today
  { id: 5, name: 'Bread', expirationDate: '2026-12-08' }, // tomorrow
  { id: 6, name: 'Cream', expirationDate: '2026-12-06' }, // expired yesterday
];

test('expired (before today) is expired', () => {
  expect(daysUntil('2026-12-06', today)).toBe(-1);
  expect(expiryStatus('2026-12-06', today)).toBe('expired');
  expect(expiryStyle(-1).label).toBe('Expired');
});

test('expiring today is urgent but not expired', () => {
  expect(daysUntil('2026-12-07', today)).toBe(0);
  expect(expiryStatus('2026-12-07', today)).toBe('soon');
  expect(expiryStyle(0).label).toBe('Today');
});

test('tomorrow is expiring soon', () => {
  expect(daysUntil('2026-12-08', today)).toBe(1);
  expect(expiryStatus('2026-12-08', today)).toBe('soon');
});

test('three days away is the edge of the window; four days is not', () => {
  expect(expiryStatus('2026-12-10', today)).toBe('soon');
  expect(expiryStatus('2026-12-11', today)).toBe('ok');
});

test('no expiration date is never urgent', () => {
  expect(daysUntil(null, today)).toBeNull();
  expect(expiryStatus(null, today)).toBe('none');
  expect(expiryStatus(undefined, today)).toBe('none');
  expect(expiryStyle(null).label).toBe('No date');
});

test('uses the local calendar day, also late at night and across month ends', () => {
  const lateNight = new Date(2026, 11, 7, 23, 59);
  expect(expiryStatus('2026-12-07', lateNight)).toBe('soon');
  expect(daysUntil('2027-01-01', '2026-12-31')).toBe(1);
});

test('sorts urgent first and items without a date last, without mutating the input', () => {
  const input = [...items];
  expect(sortByExpiry(input).map((i) => i.name)).toEqual(['Cream', 'Milk', 'Bread', 'Yogurt', 'Rice', 'Salt']);
  expect(input).toEqual(items);
});

test('summary recalculates when the date changes', () => {
  expect(expirySummary(items, today)).toEqual({ expired: 1, soon: 3 });
  expect(expirySummary(items, '2026-12-08')).toEqual({ expired: 2, soon: 2 });
  expect(expirySummary([], today)).toEqual({ expired: 0, soon: 0 });
});
