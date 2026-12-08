import config from '../config/index.js';
import { httpError } from '../utils/httpError.js';
import { ttlCache } from '../utils/ttlCache.js';

// Open Food Facts API v3 (v2 is deprecated). Reads need no key, only a descriptive User-Agent.
// Docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
const FIELDS = 'code,product_name,generic_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags';
const TIMEOUT_MS = 8000;
const READS_PER_MINUTE = 15; // OFF limit for product reads per IP; all our users share this server's IP

const cache = ttlCache(24 * 60 * 60 * 1000); // barcode -> product, or null for "not found"
let recentCalls = [];

const UNITS = { g: 'g', kg: 'kg', ml: 'ml', l: 'L' };
const CATEGORY_TAGS = [
  ['Dairy', ['en:dairies', 'en:milks', 'en:cheeses', 'en:yogurts', 'en:butters', 'en:creams']],
  ['Meat', ['en:meats', 'en:poultries', 'en:fishes', 'en:seafood', 'en:sausages']],
  ['Grains', ['en:cereals-and-their-products', 'en:breads', 'en:pastas', 'en:rices', 'en:breakfast-cereals', 'en:flours']],
  ['Produce', ['en:fruits', 'en:vegetables', 'en:fresh-fruits', 'en:fresh-vegetables']],
];

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

// Maps an OFF product to pantry form fields. Anything OFF doesn't provide stays null: no guessing, and never an expiration date.
export function toPantryProduct(barcode, p = {}) {
  const qty = Number(p.product_quantity);
  const unit = UNITS[clean(p.product_quantity_unit).toLowerCase()];
  const hasSize = !!unit && Number.isFinite(qty) && qty > 0;
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags : [];
  return {
    barcode,
    name: (clean(p.product_name) || clean(p.generic_name)).slice(0, 150) || null,
    brand: clean(clean(p.brands).split(',')[0]).slice(0, 100) || null,
    quantity: hasSize ? Math.round(qty * 100) / 100 : null,
    unit: hasSize ? unit : null,
    packageSize: clean(p.quantity) || null, // as printed on the pack, e.g. "750 g"
    category: CATEGORY_TAGS.find(([, list]) => list.some((t) => tags.includes(t)))?.[0] ?? null,
  };
}

export async function lookupBarcode(barcode) {
  const cached = cache.get(barcode);
  if (cached !== undefined) return cached;

  const now = Date.now();
  recentCalls = recentCalls.filter((t) => now - t < 60000);
  if (recentCalls.length >= READS_PER_MINUTE) throw httpError(503, 'Too many barcode lookups right now. Wait a minute and try again.');
  recentCalls.push(now);

  const headers = { 'User-Agent': config.offUserAgent, Accept: 'application/json' };
  // Staging needs HTTP basic auth off:off (public test credentials from the OFF docs).
  if (config.offBaseUrl.includes('openfoodfacts.net')) headers.Authorization = `Basic ${Buffer.from('off:off').toString('base64')}`;

  let res;
  try {
    res = await fetch(`${config.offBaseUrl}/api/v3/product/${barcode}?fields=${FIELDS}`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw httpError(504, 'Open Food Facts took too long to respond. Try again.');
    throw httpError(502, "Couldn't reach Open Food Facts. Try again later.");
  }

  if (res.status === 429 || res.status === 503) throw httpError(503, 'Open Food Facts is busy right now. Wait a minute and try again.');
  const body = await res.json().catch(() => null);
  let product;
  if (res.status === 404 || (res.ok && !body?.product)) product = null; // unknown barcode
  else if (res.ok) product = toPantryProduct(barcode, body.product);
  else throw httpError(502, 'Open Food Facts returned an error. Try again later.');

  cache.set(barcode, product);
  return product;
}

export const _resetForTests = () => { cache.clear(); recentCalls = []; };
