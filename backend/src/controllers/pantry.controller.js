import * as pantry from '../services/pantry.service.js';
import { validatePantryItem } from '../utils/validate.js';
import { httpError } from '../utils/httpError.js';

function itemId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw httpError(404, 'Pantry item not found.');
  return id;
}

export async function list(req, res) {
  res.json({ items: await pantry.listItems(req.user.id) });
}

export async function create(req, res) {
  res.status(201).json({ item: await pantry.createItem(req.user.id, validatePantryItem(req.body)) });
}

export async function update(req, res) {
  res.json({ item: await pantry.updateItem(req.user.id, itemId(req), validatePantryItem(req.body)) });
}

export async function remove(req, res) {
  await pantry.deleteItem(req.user.id, itemId(req));
  res.status(204).end();
}
