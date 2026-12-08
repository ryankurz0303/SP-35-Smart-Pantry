import * as authService from '../services/auth.service.js';
import { validateLogin, validateRegistration } from '../utils/validate.js';

export async function register(req, res) {
  res.status(201).json(await authService.register(validateRegistration(req.body)));
}

export async function login(req, res) {
  res.json(await authService.login(validateLogin(req.body)));
}

export async function logout(req, res) {
  await authService.logout(req.token);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}
