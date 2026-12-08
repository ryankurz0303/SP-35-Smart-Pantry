import * as grocery from '../services/grocery.service.js';
import { validateGroceryItem } from '../utils/validate.js';
import { httpError } from '../utils/httpError.js';
import { dateRange } from './mealPlan.controller.js';

function itemId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw httpError(404, 'Grocery item not found.');
  return id;
}

export async function list(req, res) {
  res.json({ items: await grocery.listItems(req.user.id) });
}

export async function create(req, res) {
  res.status(201).json({ item: await grocery.createItem(req.user.id, validateGroceryItem(req.body)) });
}

export async function update(req, res) {
  res.json({ item: await grocery.updateItem(req.user.id, itemId(req), validateGroceryItem(req.body, { partial: true })) });
}

export async function remove(req, res) {
  await grocery.deleteItem(req.user.id, itemId(req));
  res.status(204).end();
}

export async function generate(req, res) {
  res.json(await grocery.generateFromPlan(req.user.id, dateRange(req.body ?? {})));
}
