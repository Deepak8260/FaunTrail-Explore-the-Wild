import { getPool } from '../database/pool.js';

export const toCategory = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  animalCount: row.animal_count,
});

// Stable order: by id (the order categories were created in).
export async function listAll(db = getPool()) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.description, count(a.id)::int AS animal_count
       FROM categories c LEFT JOIN animals a ON a.category_id = c.id
      GROUP BY c.id
      ORDER BY c.id`
  );
  return rows.map(toCategory);
}
