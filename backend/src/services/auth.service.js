import { createHash, randomBytes } from 'node:crypto';
import { query } from '../db/pool.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { httpError } from '../utils/httpError.js';

const SESSION_DAYS = 30;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const dummyHash = await hashPassword(randomBytes(16).toString('hex'));

async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  await query('DELETE FROM sessions WHERE user_id = ? AND expires_at <= NOW()', [userId]);
  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ${SESSION_DAYS} DAY)`,
    [userId, hashToken(token)],
  );
  return token;
}

export async function register({ name, email, password }) {
  const passwordHash = await hashPassword(password);
  let result;
  try {
    result = await query('INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)', [email, passwordHash, name]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw httpError(409, 'An account with this email already exists.');
    throw err;
  }
  const user = { id: result.insertId, email, name };
  return { token: await createSession(user.id), user };
}

export async function login({ email, password }) {
  const [row] = await query('SELECT id, email, display_name AS name, password_hash FROM users WHERE email = ?', [email]);
  const ok = await verifyPassword(password, row ? row.password_hash : dummyHash);
  if (!row || !ok) throw httpError(401, 'Invalid email or password.');
  const user = { id: row.id, email: row.email, name: row.name };
  return { token: await createSession(user.id), user };
}

export async function findUserByToken(token) {
  const [user] = await query(
    `SELECT u.id, u.email, u.display_name AS name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > NOW()`,
    [hashToken(token)],
  );
  return user ?? null;
}

export async function logout(token) {
  await query('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
}
