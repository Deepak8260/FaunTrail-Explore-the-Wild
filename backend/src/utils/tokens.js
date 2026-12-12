import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { unauthorized } from './AppError.js';

const { jwtSecret, issuer, audience, accessTtlSeconds } = config.auth;

// Access token: short-lived, signed JWT. `sid` ties it to a server-side session so logout is immediate.
export function signAccessToken({ userId, sessionId }) {
  return jwt.sign({ sid: sessionId }, jwtSecret, {
    algorithm: 'HS256',
    subject: String(userId),
    issuer,
    audience,
    expiresIn: accessTtlSeconds,
  });
}

export function verifyAccessToken(token) {
  try {
    const p = jwt.verify(token, jwtSecret, { algorithms: ['HS256'], issuer, audience });
    const userId = Number(p.sub);
    const sessionId = Number(p.sid);
    if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(sessionId)) throw new Error('bad claims');
    return { userId, sessionId };
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw unauthorized('Access token has expired', 'TOKEN_EXPIRED');
    throw unauthorized('Invalid access token', 'INVALID_TOKEN');
  }
}

// Refresh token: opaque random value. Only its hash is stored in the database.
export const generateRefreshToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
