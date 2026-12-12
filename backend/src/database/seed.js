import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from './pool.js';
import { getStorageConfig } from '../config/storage.js';
import { putObject } from '../services/storageService.js';

const SEEDS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../database/seeds');
const IMAGE_FILES = ['primary', 'gallery-1', 'gallery-2'];

// image-credits.csv: slug,file,title,author,license,source_url (simple CSV, no embedded newlines; titles may contain commas inside quotes).
function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

export async function loadCredits() {
  const text = await fs.readFile(path.join(SEEDS_DIR, 'image-credits.csv'), 'utf8');
  const [header, ...lines] = text.split(/\r?\n/).filter((l) => l.trim());
  const cols = parseCsvLine(header);
  const credits = new Map();
  for (const line of lines) {
    const row = Object.fromEntries(parseCsvLine(line).map((v, i) => [cols[i], v]));
    credits.set(`${row.slug}/${row.file}`, row);
  }
  return credits;
}

// The caption shown under each photo: who took it and under which licence (the licences require this credit).
export const attributionFor = (credit) => `Photo by ${credit.author} (${credit.license}), via Wikimedia Commons`;

// Safe to rerun: rows are upserted and objects are overwritten with identical content.
// uploadImages=false skips object storage (used by API tests); database rows are written either way.
export async function seed({ log = console.log, uploadImages = true } = {}) {
  const data = JSON.parse(await fs.readFile(path.join(SEEDS_DIR, 'data.json'), 'utf8'));
  const { bucket } = getStorageConfig();
  const credits = await loadCredits();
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

      // Drop rows for images this seed no longer provides (for example the old SVG placeholders) BEFORE adding the new ones,
      // so the "at most one primary image per animal" rule is never broken part-way.
      const keys = IMAGE_FILES.map((name) => `animals/${a.slug}/${name}.jpg`);
      await client.query('DELETE FROM animal_images WHERE animal_id = $1 AND NOT (object_key = ANY($2::text[]))', [animalId, keys]);
      for (const name of IMAGE_FILES) {
        const file = `${name}.jpg`;
        const credit = credits.get(`${a.slug}/${file}`);
        if (!credit) throw new Error(`No credit listed for ${a.slug}/${file} in image-credits.csv`);
        const body = await fs.readFile(path.join(SEEDS_DIR, 'images', a.slug, file));
        const key = `animals/${a.slug}/${file}`;
        if (uploadImages) await putObject({ key, body, contentType: 'image/jpeg', cacheControl: 'public, max-age=86400' });
        await client.query(
          `INSERT INTO animal_images (animal_id, bucket_name, object_key, image_type, is_primary, attribution)
           VALUES ($1, $2, $3, 'photo', $4, $5)
           ON CONFLICT (animal_id, object_key) DO UPDATE SET
             bucket_name = EXCLUDED.bucket_name, image_type = 'photo', is_primary = EXCLUDED.is_primary, attribution = EXCLUDED.attribution`,
          [animalId, bucket, key, name === 'primary', attributionFor(credit)]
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
