import { getPool } from '../database/pool.js';

export async function create({ userId, tokenHash, expiresAt }, db = getPool()) {
  const { rows } = await db.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id',
    [userId, tokenHash, expiresAt]
  );
  return rows[0].id;
}

// FOR UPDATE serialises concurrent refreshes of the same token.
export async function findByHashForUpdate(tokenHash, db) {
  const { rows } = await db.query(
    'SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE',
    [tokenHash]
  );
  return rows[0];
}

export async function revokeById(id, db = getPool()) {
  const { rowCount } = await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]);
  return rowCount === 1;
}

export async function revokeByHash(tokenHash, db = getPool()) {
  const { rowCount } = await db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
    [tokenHash]
  );
  return rowCount;
}

export async function revokeAllForUser(userId, db = getPool()) {
  const { rowCount } = await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  return rowCount;
}

export async function purgeExpired(db = getPool()) {
  await db.query("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '1 day'");
}

// Used on every authenticated request: the session must exist, belong to the user, be unrevoked and unexpired.
export async function findActiveSessionUser(sessionId, userId, db = getPool()) {
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.created_at
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
      WHERE rt.id = $1 AND rt.user_id = $2 AND rt.revoked_at IS NULL AND rt.expires_at > now()`,
    [sessionId, userId]
  );
  return rows[0];
}
