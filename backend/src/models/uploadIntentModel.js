import { getPool } from '../database/pool.js';

export const toUploadIntent = (r) => ({
  id: r.id,
  publicId: r.public_id,
  userId: r.user_id,
  purpose: r.purpose,
  objectKey: r.object_key,
  contentType: r.content_type,
  sizeBytes: r.size_bytes,
  status: r.status,
  expiresAt: r.expires_at,
  completedAt: r.completed_at,
  etag: r.etag,
});

export async function countActivePending(userId, db = getPool()) {
  const { rows } = await db.query(
    "SELECT count(*)::int AS n FROM upload_intents WHERE user_id = $1 AND status = 'pending' AND expires_at > now()",
    [userId]
  );
  return rows[0].n;
}

export async function create({ userId, purpose, objectKey, contentType, sizeBytes, expiresAt }, db = getPool()) {
  const { rows } = await db.query(
    `INSERT INTO upload_intents (user_id, purpose, object_key, content_type, size_bytes, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userId, purpose, objectKey, contentType, sizeBytes, expiresAt]
  );
  return toUploadIntent(rows[0]);
}

// Looked up by (public id AND owner): another user's upload id is indistinguishable from one that does not exist.
export async function findOwned(publicId, userId, db = getPool()) {
  const { rows } = await db.query('SELECT * FROM upload_intents WHERE public_id = $1 AND user_id = $2', [publicId, userId]);
  return rows[0] ? toUploadIntent(rows[0]) : null;
}

export async function markCompleted(id, etag, db = getPool()) {
  const { rowCount } = await db.query(
    "UPDATE upload_intents SET status = 'completed', completed_at = now(), etag = $2 WHERE id = $1 AND status = 'pending'",
    [id, etag]
  );
  return rowCount === 1;
}

export async function markRejected(id, db = getPool()) {
  await db.query("UPDATE upload_intents SET status = 'rejected' WHERE id = $1 AND status = 'pending'", [id]);
}

// Locks the rows so two requests cannot attach the same upload at once.
export async function lockByPublicIds(publicIds, db) {
  const { rows } = await db.query('SELECT * FROM upload_intents WHERE public_id = ANY($1::uuid[]) FOR UPDATE', [publicIds]);
  return rows.map(toUploadIntent);
}

export async function attachedIntentIds(intentIds, db = getPool()) {
  const { rows } = await db.query('SELECT upload_intent_id FROM observation_images WHERE upload_intent_id = ANY($1::bigint[])', [intentIds]);
  return new Set(rows.map((r) => r.upload_intent_id));
}
