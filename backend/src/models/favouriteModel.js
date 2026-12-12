import { getPool } from '../database/pool.js';
import { SUMMARY_SELECT, toAnimalSummary } from './animalModel.js';

export async function listForUser(userId, db = getPool()) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_SELECT}, f.created_at AS favourited_at
       FROM favourites f
       JOIN animals a ON a.id = f.animal_id
       JOIN categories c ON c.id = a.category_id
       LEFT JOIN animal_images i ON i.animal_id = a.id AND i.is_primary
      WHERE f.user_id = $1
      ORDER BY f.created_at DESC, f.id DESC`,
    [userId]
  );
  return rows.map((r) => ({ animal: toAnimalSummary(r), createdAt: r.favourited_at }));
}

// The unique (user_id, animal_id) constraint is the final safeguard; ON CONFLICT turns a duplicate into "no row".
export async function add(userId, animalId, db = getPool()) {
  const { rows } = await db.query(
    `INSERT INTO favourites (user_id, animal_id) VALUES ($1, $2)
     ON CONFLICT (user_id, animal_id) DO NOTHING RETURNING created_at`,
    [userId, animalId]
  );
  return rows[0]?.created_at ?? null;
}

export async function remove(userId, animalId, db = getPool()) {
  const { rowCount } = await db.query('DELETE FROM favourites WHERE user_id = $1 AND animal_id = $2', [userId, animalId]);
  return rowCount === 1;
}
