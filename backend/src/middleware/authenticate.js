import * as sessions from '../models/refreshTokenModel.js';
import { toPublicUser } from '../models/userModel.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { unauthorized, forbidden } from '../utils/AppError.js';

// Requires "Authorization: Bearer <access token>". The role always comes from the database, never the token.
export async function authenticate(req, res, next) {
  const header = req.get('authorization') ?? '';
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
  if (!match) throw unauthorized('Authentication required');

  const { userId, sessionId } = verifyAccessToken(match[1]);
  const row = await sessions.findActiveSessionUser(sessionId, userId);
  if (!row) throw unauthorized('Session has ended; please sign in again', 'SESSION_ENDED');

  req.user = toPublicUser(row);
  req.sessionId = sessionId;
  next();
}

// Usage: router.get('/x', authenticate, requireRole('admin'), handler)
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) throw unauthorized('Authentication required');
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};

// Ownership check for private records. `ownerId` is the owner's user id from the loaded record.
// Admins pass only when allowAdmin is true.
export function assertOwner(req, ownerId, { allowAdmin = false } = {}) {
  if (!req.user) throw unauthorized('Authentication required');
  if (req.user.id === ownerId) return;
  if (allowAdmin && req.user.role === 'admin') return;
  throw forbidden();
}

// For public endpoints that show more to a signed-in viewer. No header = anonymous.
// A header that is present but invalid/expired is still a 401, so clients know to refresh.
export async function optionalAuthenticate(req, res, next) {
  if (!req.get('authorization')) return next();
  return authenticate(req, res, next);
}
