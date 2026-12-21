import { getUserById } from '../services/auth.service.js';
import ApiError from '../utils/ApiError.js';
import { AUTH_COOKIE, verifyToken } from '../utils/token.js';

const unauthenticated = () =>
  ApiError.unauthorized('Authentication required', { code: 'UNAUTHENTICATED' });

/**
 * Requires a valid auth cookie. Sets req.user to the logged-in user (without
 * passwordHash). A missing, invalid or expired token, or a user that no longer
 * exists, gives 401 UNAUTHENTICATED.
 */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) throw unauthenticated();

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw unauthenticated();
  }

  const user = await getUserById(payload.sub);
  if (!user) throw unauthenticated();

  req.user = user;
  next();
}
