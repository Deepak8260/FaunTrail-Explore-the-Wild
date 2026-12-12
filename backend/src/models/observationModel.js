import { getPool } from '../database/pool.js';

// Three audiences, three shapes. Image object keys and bucket names are never part of ANY of them.
//   public : anyone, approved observations only
//   owner  : the submitter (adds review outcome + image ids)
//   admin  : administrators (adds submitter and reviewer)
export function toObservation(row, level, images) {
  const base = {
    id: row.id,
    title: row.title,
    description: row.description,
    location: row.location,
    observationDate: row.observation_date,
    status: row.status,
    createdAt: row.created_at,
    submittedBy: { name: row.submitter_name },
    imageCount: row.image_count,
  };
  if (level === 'public') return images ? { ...base, images: images.map(toPublicImage) } : base;

  const own = { ...base, rejectionReason: row.rejection_reason, reviewedAt: row.reviewed_at, updatedAt: row.updated_at };
  if (images) own.images = images.map(toOwnerImage);
  if (level === 'owner') return own;

  return {
    ...own,
    submittedBy: { id: row.user_id, name: row.submitter_name },
    reviewedBy: row.reviewed_by ? { id: row.reviewed_by, name: row.reviewer_name } : null,
  };
}
const toOwnerImage = (r) => ({ id: r.id, contentType: r.content_type, sizeBytes: r.size_bytes });
const toPublicImage = (r) => ({ id: r.id });

const SELECT = `
  SELECT o.*, u.name AS submitter_name, rv.name AS reviewer_name,
         (SELECT count(*) FROM observation_images oi WHERE oi.observation_id = o.id)::int AS image_count
    FROM observations o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN users rv ON rv.id = o.reviewed_by`;

const ORDER = {
  publicNewest: 'o.observation_date DESC, o.id DESC',
  newest: 'o.created_at DESC, o.id DESC',
  oldest: 'o.created_at ASC, o.id ASC',
};

async function page({ where, params, order, limit, offset }, db) {
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, count] = await Promise.all([
    db.query(`${SELECT} ${whereSql} ORDER BY ${ORDER[order]} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
    db.query(`SELECT count(*)::int AS total FROM observations o ${whereSql}`, params),
  ]);
  return { rows: rows.rows, total: count.rows[0].total };
}

export const listApproved = ({ limit, offset }, db = getPool()) =>
  page({ where: ["o.status = 'approved'"], params: [], order: 'publicNewest', limit, offset }, db);

export function listForUser(userId, { status, limit, offset }, db = getPool()) {
  const where = ['o.user_id = $1'];
  const params = [userId];
  if (status) { params.push(status); where.push(`o.status = $${params.length}`); }
  return page({ where, params, order: 'newest', limit, offset }, db);
}

export function listForAdmin({ status, limit, offset }, db = getPool()) {
  const where = [];
  const params = [];
  if (status !== 'all') { params.push(status); where.push(`o.status = $${params.length}`); }
  return page({ where, params, order: status === 'pending' ? 'oldest' : 'newest', limit, offset }, db);
}

export async function findById(id, db = getPool()) {
  const { rows } = await db.query(`${SELECT} WHERE o.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function imagesOf(observationId, db = getPool()) {
  const { rows } = await db.query(
    'SELECT id, content_type, size_bytes FROM observation_images WHERE observation_id = $1 ORDER BY id',
    [observationId]
  );
  return rows;
}

// The object must belong to THIS observation: both ids are in the WHERE clause.
export async function findImageOf(observationId, imageId, db = getPool()) {
  const { rows } = await db.query(
    'SELECT id, object_key, content_type FROM observation_images WHERE id = $1 AND observation_id = $2',
    [imageId, observationId]
  );
  return rows[0] ?? null;
}

// status/reviewed_* are NOT parameters: a new observation is always 'pending' (column default), unreviewed.
export async function insert({ userId, title, description, location, observationDate }, db) {
  const { rows } = await db.query(
    `INSERT INTO observations (user_id, title, description, location, observation_date)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, title, description, location, observationDate]
  );
  return rows[0].id;
}

export async function insertImage({ observationId, bucketName, objectKey, uploadIntentId, contentType, sizeBytes }, db) {
  await db.query(
    `INSERT INTO observation_images (observation_id, bucket_name, object_key, upload_intent_id, content_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [observationId, bucketName, objectKey, uploadIntentId, contentType, sizeBytes]
  );
}

// Only a PENDING observation can be reviewed; the check and the change are one atomic statement.
export async function review({ id, decision, reviewerId, rejectionReason }, db = getPool()) {
  const { rowCount } = await db.query(
    `UPDATE observations
        SET status = $2, reviewed_by = $3, reviewed_at = now(), rejection_reason = $4
      WHERE id = $1 AND status = 'pending'`,
    [id, decision, reviewerId, decision === 'rejected' ? rejectionReason : null]
  );
  return rowCount === 1;
}
