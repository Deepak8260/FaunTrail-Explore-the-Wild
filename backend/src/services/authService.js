import * as users from '../models/userModel.js';
import * as sessions from '../models/refreshTokenModel.js';
import { withTransaction } from '../database/transaction.js';
import { config } from '../config/index.js';
import { hashPassword, verifyPassword, dummyVerify } from '../utils/password.js';
import { signAccessToken, generateRefreshToken, hashToken } from '../utils/tokens.js';
import { conflict, unauthorized } from '../utils/AppError.js';

const { refreshTtlSeconds, accessTtlSeconds } = config.auth;
const INVALID_LOGIN = 'Invalid email or password';

// Creates a server-side session and returns the tokens for it.
async function startSession(user, db) {
  const refreshToken = generateRefreshToken();
  const sessionId = await sessions.create(
    { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + refreshTtlSeconds * 1000) },
    db
  );
  return {
    user: users.toPublicUser(user),
    accessToken: signAccessToken({ userId: user.id, sessionId }),
    expiresIn: accessTtlSeconds,
    refreshToken,
  };
}

export async function register({ name, email, password }) {
  const passwordHash = await hashPassword(password);
  let user;
  try {
    // Role is fixed here. Public registration can only ever create an ordinary user.
    user = await users.create({ name, email, passwordHash, role: 'user' });
  } catch (err) {
    if (err.code === '23505') throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
    throw err;
  }
  return startSession(user);
}

export async function login({ email, password }) {
  const user = await users.findByEmail(email);
  if (!user) {
    await dummyVerify(password);
    throw unauthorized(INVALID_LOGIN, 'INVALID_CREDENTIALS');
  }
  if (!(await verifyPassword(password, user.password_hash))) throw unauthorized(INVALID_LOGIN, 'INVALID_CREDENTIALS');
  sessions.purgeExpired().catch(() => {}); // housekeeping; failure must not block login
  return startSession(user);
}

// Rotates the refresh token. Presenting an already-used token means it may have been stolen,
// so every session of that user is revoked.
export async function refresh(rawToken) {
  if (!rawToken) throw unauthorized('Refresh token missing', 'REFRESH_TOKEN_MISSING');
  const tokenHash = hashToken(rawToken);

  const result = await withTransaction(async (db) => {
    const row = await sessions.findByHashForUpdate(tokenHash, db);
    if (!row) return { error: unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN') };
    if (row.revoked_at) {
      await sessions.revokeAllForUser(row.user_id, db);
      return { error: unauthorized('Refresh token was already used; please sign in again', 'REFRESH_TOKEN_REUSED') };
    }
    if (new Date(row.expires_at) <= new Date()) return { error: unauthorized('Session has expired', 'REFRESH_TOKEN_EXPIRED') };

    const user = await users.findById(row.user_id, db);
    if (!user) return { error: unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN') };
    await sessions.revokeById(row.id, db);
    return { session: await startSession(user, db) };
  });

  if (result.error) throw result.error; // thrown after COMMIT so revocation on reuse is persisted
  return result.session;
}

export async function logout(rawToken) {
  if (rawToken) await sessions.revokeByHash(hashToken(rawToken));
}

export async function getCurrentUser(userId) {
  const user = await users.findById(userId);
  return user ? users.toPublicUser(user) : null;
}
