import jwt from 'jsonwebtoken';
import env from '../config/env.js';

export const AUTH_COOKIE = 'token';
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const ALGORITHM = 'HS256';

// clearCookie must be given the same attributes the cookie was set with, or
// browsers keep the original.
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
});

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: '7d',
  });
}

/** Returns the decoded payload; throws if the token is invalid or expired. */
export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE, token, { ...cookieOptions(), maxAge: TOKEN_TTL_MS });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions());
}
