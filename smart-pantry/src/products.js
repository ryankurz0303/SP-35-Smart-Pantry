import { api, ApiError } from './api';

// UPC-E/EAN-8 = 8 digits, UPC-A = 12, EAN-13 = 13. The backend also checks the check digit.
export const BARCODE_RE = /^(\d{8}|\d{12}|\d{13})$/;

// Reusable product lookup for scanned or typed barcodes, backed by Open Food Facts via our API.
// Resolves { found: true, product } or { found: false, barcode }; throws ApiError for bad codes and network/server errors.
export async function lookupProduct(barcode) {
  const code = String(barcode ?? '').trim();
  if (!BARCODE_RE.test(code)) throw new ApiError('Barcodes are 8, 12 or 13 digits (UPC or EAN).', 400);
  return api(`/products/${code}`);
}

// Starting values for the Add Item form. Only what Open Food Facts provided is filled in; never an expiration date.
export function formFromLookup(result) {
  if (!result.found) {
    return { barcode: result.barcode, notice: 'Not found in Open Food Facts. Enter the details yourself.' };
  }
  const { packageSize, ...product } = result.product;
  const about = [product.brand, packageSize].filter(Boolean).join(', ');
  return {
    ...product, // barcode, name, brand, quantity, unit, category (null = leave the form default)
    notice: `Filled in from Open Food Facts${about ? ` (${about})` : ''}. Check the details and add an expiration date if it has one.`,
  };
}
