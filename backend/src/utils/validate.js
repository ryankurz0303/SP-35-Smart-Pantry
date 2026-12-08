import { httpError } from './httpError.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Real calendar date in YYYY-MM-DD form (rejects 2026-02-30).
export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// GS1 check digit over all digits but the last (weights 3,1,3,... from the right).
function hasValidCheckDigit(code) {
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// UPC-E (8 digits, number system 0/1) -> the UPC-A it abbreviates.
function expandUpcE(code) {
  const [ns, d1, d2, d3, d4, d5, d6, check] = code;
  let body;
  if ('012'.includes(d6)) body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === '3') body = `${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === '4') body = `${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${ns}${body}${check}`;
}

// Returns the UPC/EAN to look up (EAN-13, UPC-A, EAN-8, or UPC-E expanded to UPC-A), or null if it isn't a valid one.
// Limitation: an 8-digit code that passes the EAN-8 check is treated as EAN-8 even if it was a UPC-E.
export function normalizeBarcode(value) {
  const code = typeof value === 'string' ? value.trim() : '';
  if (/^(\d{12}|\d{13})$/.test(code)) return hasValidCheckDigit(code) ? code : null;
  if (!/^\d{8}$/.test(code)) return null;
  if (hasValidCheckDigit(code)) return code;
  if (/^[01]/.test(code)) {
    const upcA = expandUpcE(code);
    if (hasValidCheckDigit(upcA)) return upcA;
  }
  return null;
}

function fail(errors) {
  if (errors.length) throw httpError(400, errors.join(' '));
}

export function validateRegistration(body = {}) {
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const errors = [];
  if (!name || name.length > 100) errors.push('Name is required (max 100 characters).');
  if (!EMAIL_RE.test(email) || email.length > 255) errors.push('A valid email is required.');
  if (password.length < 8 || password.length > 128) errors.push('Password must be 8-128 characters.');
  fail(errors);
  return { name, email, password };
}

export function validateLogin(body = {}) {
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  fail(!email || !password ? ['Email and password are required.'] : []);
  return { email, password };
}

// Full item for create; with partial, only the fields present (edit / tick / confirm).
export function validateGroceryItem(body = {}, { partial = false } = {}) {
  const out = {};
  const errors = [];
  const has = (k) => !partial || body[k] !== undefined;
  if (has('name')) {
    const name = str(body.name);
    if (!name || name.length > 150) errors.push('Name is required (max 150 characters).');
    else out.name = name;
  }
  if (has('quantity')) {
    const raw = body.quantity === undefined ? 1 : body.quantity;
    const q = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
    if (!Number.isFinite(q) || q <= 0 || q > 99999999.99) errors.push('Quantity must be a number greater than 0.');
    else out.quantity = Math.round(q * 100) / 100;
  }
  if (has('unit')) {
    const unit = body.unit === undefined ? 'pcs' : str(body.unit);
    if (!unit || unit.length > 20) errors.push('Unit is required (max 20 characters).');
    else out.unit = unit;
  }
  if (has('section')) {
    const section = str(body.section) || 'Other';
    if (section.length > 50) errors.push('Section must be 50 characters or fewer.');
    else out.section = section;
  }
  if (partial && body.isChecked !== undefined) {
    if (typeof body.isChecked !== 'boolean') errors.push('isChecked must be true or false.');
    else out.isChecked = body.isChecked;
  }
  if (partial && body.needsReview !== undefined) {
    if (body.needsReview !== false) errors.push('needsReview can only be set to false (confirmed).');
    else out.needsReview = false;
  }
  if (partial && !errors.length && !Object.keys(out).length) errors.push('Nothing to update.');
  fail(errors);
  return out;
}

export function validatePantryItem(body = {}) {
  const name = str(body.name);
  const unit = str(body.unit);
  const category = str(body.category) || 'Other';
  const rawQty = body.quantity;
  const quantity = typeof rawQty === 'number' || (typeof rawQty === 'string' && rawQty.trim() !== '') ? Number(rawQty) : NaN;
  const expirationDate = body.expirationDate == null || body.expirationDate === '' ? null : body.expirationDate;
  // Optional, only set when the item came from a barcode lookup.
  const barcode = body.barcode == null || body.barcode === '' ? null : normalizeBarcode(String(body.barcode));
  const brand = str(body.brand) || null;

  const errors = [];
  if (body.barcode && !barcode) errors.push('Barcode must be a valid UPC or EAN.');
  if (brand && brand.length > 100) errors.push('Brand must be 100 characters or fewer.');
  if (!name || name.length > 150) errors.push('Name is required (max 150 characters).');
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > 99999999.99) errors.push('Quantity must be a number of 0 or more.');
  if (!unit || unit.length > 20) errors.push('Unit is required (max 20 characters).');
  if (category.length > 50) errors.push('Category must be 50 characters or fewer.');
  if (expirationDate !== null && !isValidDate(expirationDate)) errors.push('Expiration date must be a real date in YYYY-MM-DD format.');
  fail(errors);

  return { name, quantity: Math.round(quantity * 100) / 100, unit, category, expirationDate, barcode, brand };
}
