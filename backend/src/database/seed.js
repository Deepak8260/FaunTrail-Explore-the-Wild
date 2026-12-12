import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from './pool.js';
import { getStorageConfig } from '../config/storage.js';
import { putObject } from '../services/storageService.js';

const SEEDS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../database/seeds');
const ATTRIBUTION = 'Original FaunTrail placeholder illustration (no third-party licence).';
const IMAGE_FILES = ['primary', 'gallery-1', 'gallery-2'];

// Safe to rerun: rows are upserted and objects are overwritten with identical content.
// uploadImages=false skips object storage (used by API tests); database rows are written either way.
export async function seed({ log = console.log, uploadImages = true } = {}) {
  const data = JSON.parse(await fs.readFile(path.join(SEEDS_DIR, 'data.json'), 'utf8'));
  const { bucket } = getStorageConfig();
  const client = await getPool().connect();
  let images = 0;

  try {
    await client.query('BEGIN');

    const categoryIds = new Map();
    for (const c of data.categories) {
      const { rows } = await client.query(
        `INSERT INTO categories (name, description) VALUES ($1, $2)
         ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
        [c.name, c.description]
      );
      categoryIds.set(c.name, rows[0].id);
    }

    for (const a of data.animals) {
      const categoryId = categoryIds.get(a.category);
      if (!categoryId) throw new Error(`Unknown category "${a.category}" for ${a.slug}`);

      const { rows } = await client.query(
        `INSERT INTO animals (common_name, scientific_name, slug, category_id, description, habitat,
                              geographic_distribution, diet, average_lifespan, conservation_status, interesting_facts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (slug) DO UPDATE SET
           common_name = EXCLUDED.common_name, scientific_name = EXCLUDED.scientific_name,
           category_id = EXCLUDED.category_id, description = EXCLUDED.description, habitat = EXCLUDED.habitat,
           geographic_distribution = EXCLUDED.geographic_distribution, diet = EXCLUDED.diet,
           average_lifespan = EXCLUDED.average_lifespan, conservation_status = EXCLUDED.conservation_status,
           interesting_facts = EXCLUDED.interesting_facts
         RETURNING id`,
        [a.commonName, a.scientificName, a.slug, categoryId, a.description, a.habitat, a.geographicDistribution,
         a.diet, a.averageLifespan, a.conservationStatus, a.interestingFacts]
      );
      const animalId = rows[0].id;

      for (const name of IMAGE_FILES) {
        const body = await fs.readFile(path.join(SEEDS_DIR, 'images', a.slug, `${name}.svg`));
        const key = `animals/${a.slug}/${name}.svg`;
        if (uploadImages) await putObject({ key, body, contentType: 'image/svg+xml', cacheControl: 'public, max-age=86400' });
        await client.query(
          `INSERT INTO animal_images (animal_id, bucket_name, object_key, image_type, is_primary, attribution)
           VALUES ($1, $2, $3, 'illustration', $4, $5)
           ON CONFLICT (animal_id, object_key) DO UPDATE SET
             bucket_name = EXCLUDED.bucket_name, is_primary = EXCLUDED.is_primary, attribution = EXCLUDED.attribution`,
          [animalId, bucket, key, name === 'primary', ATTRIBUTION]
        );
        images++;
      }
      log(`seeded ${a.slug}`);
    }

    await client.query('COMMIT');
    return { categories: data.categories.length, animals: data.animals.length, images };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const r = await seed();
    console.log(`Seed complete: ${r.categories} categories, ${r.animals} animals, ${r.images} images.`);
  } catch (err) {
    console.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
