import config from '../config/index.js';
import { query } from '../db/pool.js';

async function checkDatabase() {
  try {
    await query('SELECT 1');
    return 'up';
  } catch {
    return 'down';
  }
}

export async function getHealth() {
  return {
    status: 'ok', // the API process is alive; see `database` for MySQL reachability
    service: 'smart-pantry-backend',
    environment: config.env,
    database: await checkDatabase(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
