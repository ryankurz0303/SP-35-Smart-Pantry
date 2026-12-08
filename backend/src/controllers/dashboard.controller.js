import { getDashboard } from '../services/dashboard.service.js';
import { isValidDate } from '../utils/validate.js';
import { httpError } from '../utils/httpError.js';

export async function dashboard(req, res) {
  const date = req.query.date ?? new Date().toISOString().slice(0, 10);
  if (!isValidDate(date)) throw httpError(400, 'date must be a real date in YYYY-MM-DD format.');
  res.json(await getDashboard(req.user.id, date));
}
