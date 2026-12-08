import { lookupBarcode } from '../services/openFoodFacts.service.js';
import { normalizeBarcode } from '../utils/validate.js';
import { httpError } from '../utils/httpError.js';

// 200 { found: false } for unknown barcodes (not 404), so the app can't confuse it with a missing route.
export async function lookup(req, res) {
  const barcode = normalizeBarcode(req.params.barcode);
  if (!barcode) throw httpError(400, 'Enter a valid UPC or EAN barcode (8, 12 or 13 digits).');
  const product = await lookupBarcode(barcode);
  res.json(product ? { found: true, product } : { found: false, barcode });
}
