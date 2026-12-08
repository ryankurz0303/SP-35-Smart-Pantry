// Ingredient name matching and unit conversion shared by the Recipe Finder and grocery generation.

// Limitation: word-level name matching ("whole milk" covers "milk", "salt" doesn't cover "unsalted butter").
// Good enough for suggestions; switch to Spoonacular's ingredient parsing if matches prove unreliable.
export const words = (s) =>
  String(s ?? '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, ''));

export const nameKey = (s) => words(s).join(' ');

export function namesMatch(a, b) {
  const aw = words(a);
  const bw = words(b);
  if (!aw.length || !bw.length) return false;
  const [short, long] = aw.length <= bw.length ? [aw, bw] : [bw, aw];
  return short.every((w) => long.includes(w));
}

export const pantryHas = (ingredientName, pantryNames) => pantryNames.some((p) => namesMatch(ingredientName, p));

// Exact, standard conversions only. Mass <-> volume needs a density per food, so it is never converted.
const UNIT_TABLE = {
  mass: { g: 1, gram: 1, kg: 1000, kilogram: 1000, oz: 28.3495, ounce: 28.3495, lb: 453.592, pound: 453.592 },
  volume: {
    ml: 1, milliliter: 1, millilitre: 1, l: 1000, liter: 1000, litre: 1000,
    tsp: 4.92892, teaspoon: 4.92892, tbsp: 14.7868, tablespoon: 14.7868, cup: 236.588, 'fl oz': 29.5735,
  },
  count: { '': 1, pc: 1, pcs: 1, piece: 1, whole: 1, each: 1, ea: 1, large: 1, medium: 1, small: 1 },
};

export const normUnit = (u) => String(u ?? '').trim().toLowerCase().replace(/\.$/, '').replace(/(?<=[a-z]{2})s$/, '');

// { family: 'mass' | 'volume' | 'count', amount in g / ml / pieces } or null when the unit isn't a known one.
export function toBase(quantity, unit) {
  const u = normUnit(unit);
  for (const [family, table] of Object.entries(UNIT_TABLE)) {
    if (Object.hasOwn(table, u)) return { family, amount: quantity * table[u] };
  }
  return null;
}

export const BASE_UNIT = { mass: 'g', volume: 'ml', count: 'pcs' };
