import { findUserByToken } from '../services/auth.service.js';
import { httpError } from '../utils/httpError.js';

// Expects "Authorization: Bearer <token>". Sets req.user ({ id, email, name }) and req.token.
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw httpError(401, 'Please sign in.');

  const user = await findUserByToken(token);
  if (!user) throw httpError(401, 'Your session has expired. Please sign in again.');

  req.user = user;
  req.token = token;
  next();
}
