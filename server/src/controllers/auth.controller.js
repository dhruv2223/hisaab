import * as authService from '../services/auth.service.js';
import { clearAuthCookie, setAuthCookie, signToken } from '../utils/token.js';

// The token only ever travels in the httpOnly cookie, never in a response body.

export async function register(req, res) {
  const user = await authService.register(req.body);
  setAuthCookie(res, signToken(user.id));
  res.status(201).json({ data: { user } });
}

export async function login(req, res) {
  const user = await authService.login(req.body);
  setAuthCookie(res, signToken(user.id));
  res.json({ data: { user } });
}

export function logout(req, res) {
  clearAuthCookie(res);
  res.json({ data: { ok: true } });
}

export function me(req, res) {
  res.json({ data: { user: req.user } });
}
