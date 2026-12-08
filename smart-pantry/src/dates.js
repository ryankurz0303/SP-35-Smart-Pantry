import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const pad = (n) => String(n).padStart(2, '0');
const fromISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const SOON_DAYS = 3; // "expiring soon" window, matches the backend dashboard

// Local calendar date as YYYY-MM-DD (not UTC, so late-evening dates don't jump a day).
export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Whole days from today until an ISO date (negative = past). null when there's no date.
// `now` is a Date or a YYYY-MM-DD string (the value from useToday()).
export function daysUntil(iso, now = new Date()) {
  if (!iso) return null;
  const today = typeof now === 'string' ? fromISO(now) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((fromISO(iso) - today) / 86400000);
}

export const addDays = (iso, n) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n); // local calendar arithmetic, safe across DST changes
  return todayISO(d);
};

// Monday of the week containing iso.
export const startOfWeek = (iso) => addDays(iso, -((fromISO(iso).getDay() + 6) % 7));

export const formatDate = (iso, options) => fromISO(iso).toLocaleDateString(undefined, options);

// 'expired' (before today), 'soon' (today .. +3 days), 'ok', or 'none' (no expiration date).
export function expiryStatus(iso, now = new Date()) {
  const days = daysUntil(iso, now);
  if (days == null) return 'none';
  if (days < 0) return 'expired';
  return days <= SOON_DAYS ? 'soon' : 'ok';
}

// Most urgent first: expired, then soonest; items without a date last; ties by name. Returns a new array.
export function sortByExpiry(items) {
  return [...items].sort((a, b) =>
    (!a.expirationDate - !b.expirationDate) ||
    (a.expirationDate || '').localeCompare(b.expirationDate || '') ||
    a.name.localeCompare(b.name));
}

export function expirySummary(items, now = new Date()) {
  const counts = { expired: 0, soon: 0 };
  for (const i of items) {
    const st = expiryStatus(i.expirationDate, now);
    if (st in counts) counts[st]++;
  }
  return counts;
}

// Today's local date; changes after midnight and when the app returns to the foreground, so screens re-render.
export function useToday() {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const check = () => setToday(todayISO()); // same string = no re-render
    const timer = setInterval(check, 60000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return today;
}

export function isValidISODate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = fromISO(iso);
  const [y, m, d] = iso.split('-').map(Number);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}
