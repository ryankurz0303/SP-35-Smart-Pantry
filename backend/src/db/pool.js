import mysql from 'mysql2/promise';
import config from '../config/index.js';

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  queueLimit: 0,
  connectTimeout: 5000,
  dateStrings: ['DATE'], // keep DATE columns as 'YYYY-MM-DD' so expiry dates don't shift with time zones
  decimalNumbers: true, // return DECIMAL quantities as JS numbers instead of strings
});

// Always pass user input through `params` (prepared statement), never string-concatenate it into `sql`.
export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export default pool;
