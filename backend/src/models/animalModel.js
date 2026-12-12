import { getPool } from '../database/pool.js';
import { animalImageUrl } from '../services/storageService.js';

// ---- snake_case (database) -> camelCase (API) mapping layer ----

const toImage = (row) => ({
  id: row.id,
  url: animalImageUrl(row.object_key),
  imageType: row.image_type,
  isPrimary: row.is_primary,
  attribution: row.attribution,
});

function shorten(text, max = 160) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : max)}…`;
}

// Card-sized representation used by lists and favourites.
export const toAnimalSummary = (row) => ({
  id: row.id,
  commonName: row.common_name,
  scientificName: row.scientific_name,
  slug: row.slug,
  category: { id: row.category_id, name: row.category_name },
  conservationStatus: row.conservation_status,
  shortDescription: shorten(row.description),
  primaryImage: row.image_id
    ? toImage({ id: row.image_id, object_key: row.image_key, image_type: row.image_type, is_primary: true, attribution: row.image_attribution })
    : null,
});

export const toAnimalDetail = (row, imageRows) => ({
  id: row.id,
  commonName: row.common_name,
  scientificName: row.scientific_name,
  slug: row.slug,
  category: { id: row.category_id, name: row.category_name },
  description: row.description,
  habitat: row.habitat,
  geographicDistribution: row.geographic_distribution,
  diet: row.diet,
  averageLifespan: row.average_lifespan,
  conservationStatus: row.conservation_status,
  interestingFacts: row.interesting_facts,
  images: imageRows.map(toImage),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// Shared by list and favourites so both return identical summary shapes.
export const SUMMARY_SELECT = `
  a.id, a.common_name, a.scientific_name, a.slug, a.description, a.conservation_status,
  c.id AS category_id, c.name AS category_name,
  i.id AS image_id, i.object_key AS image_key, i.image_type, i.attribution AS image_attribution`;
export const SUMMARY_JOINS = `
  FROM animals a
  JOIN categories c ON c.id = a.category_id
  LEFT JOIN animal_images i ON i.animal_id = a.id AND i.is_primary`;

// ORDER BY comes from this whitelist, never from user input. "a.id" makes the order fully deterministic.
const ORDER_BY = {
  name: 'a.common_name ASC, a.id ASC',
  name_desc: 'a.common_name DESC, a.id DESC',
  newest: 'a.created_at DESC, a.id DESC',
};

// Escapes LIKE wildcards so user input is matched literally ("100%" does not match everything).
const likePattern = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

export async function list({ q, categoryId, sort, limit, offset }, db = getPool()) {
  const where = [];
  const params = [];
  if (q) {
    params.push(likePattern(q));
    where.push(`(a.common_name ILIKE $${params.length} OR a.scientific_name ILIKE $${params.length})`);
  }
  if (categoryId) {
    params.push(categoryId);
    where.push(`a.category_id = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rowsRes, countRes] = await Promise.all([
    db.query(
      `SELECT ${SUMMARY_SELECT} ${SUMMARY_JOINS} ${whereSql}
        ORDER BY ${ORDER_BY[sort]} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    db.query(`SELECT count(*)::int AS total FROM animals a ${whereSql}`, params),
  ]);
  return { items: rowsRes.rows.map(toAnimalSummary), total: countRes.rows[0].total };
}

const DETAIL_SELECT = `
  SELECT a.*, c.id AS category_id, c.name AS category_name
    FROM animals a JOIN categories c ON c.id = a.category_id`;

async function loadDetail(row, db) {
  if (!row) return null;
  const { rows } = await db.query(
    `SELECT id, object_key, image_type, is_primary, attribution
       FROM animal_images WHERE animal_id = $1 ORDER BY is_primary DESC, id ASC`,
    [row.id]
  );
  return toAnimalDetail(row, rows);
}

export async function findById(id, db = getPool()) {
  const { rows } = await db.query(`${DETAIL_SELECT} WHERE a.id = $1`, [id]);
  return loadDetail(rows[0], db);
}

export async function findBySlug(slug, db = getPool()) {
  const { rows } = await db.query(`${DETAIL_SELECT} WHERE a.slug = $1`, [slug]);
  return loadDetail(rows[0], db);
}

export async function exists(id, db = getPool()) {
  const { rowCount } = await db.query('SELECT 1 FROM animals WHERE id = $1', [id]);
  return rowCount === 1;
}
