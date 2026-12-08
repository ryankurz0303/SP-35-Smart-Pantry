import { getHealth } from '../services/health.service.js';

export async function healthCheck(req, res) {
  res.json(await getHealth());
}
