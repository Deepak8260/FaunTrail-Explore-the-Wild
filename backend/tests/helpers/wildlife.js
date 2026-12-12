import { seed } from '../../src/database/seed.js';
import { getPool } from '../../src/database/pool.js';
import { getDatabaseConfig } from '../../src/config/database.js';

// Loads the real seed data (5 categories, 15 animals, 45 image rows) into the TEST database. No object storage is touched.
export async function seedWildlife() {
  if (!getDatabaseConfig().database.endsWith('_test')) throw new Error('Refusing to reseed a non-test database');
  await getPool().query('TRUNCATE favourites, animal_images, animals, categories RESTART IDENTITY CASCADE');
  return seed({ log: () => {}, uploadImages: false });
}

export const animalIdBySlug = async (slug) =>
  (await getPool().query('SELECT id FROM animals WHERE slug = $1', [slug])).rows[0]?.id;
