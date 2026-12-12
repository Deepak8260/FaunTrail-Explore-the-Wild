import './helpers/env.js';
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getPublicBaseUrl } from '../src/config/storage.js';
import { animalImageUrl } from '../src/services/storageService.js';
import { setupTestDatabase, query, closePool } from './helpers/db.js';
import { seedWildlife, animalIdBySlug } from './helpers/wildlife.js';

const app = createApp();
before(async () => { await setupTestDatabase(); await seedWildlife(); });
after(closePool);

const get = (path) => request(app).get(`/api/v1${path}`);
const names = (res) => res.body.data.animals.map((a) => a.commonName);

const SUMMARY_KEYS = ['category', 'commonName', 'conservationStatus', 'id', 'primaryImage', 'scientificName', 'shortDescription', 'slug'];
const DETAIL_KEYS = ['averageLifespan', 'category', 'commonName', 'conservationStatus', 'createdAt', 'description', 'diet', 'geographicDistribution',
  'habitat', 'id', 'images', 'interestingFacts', 'scientificName', 'slug', 'updatedAt'];

const allKeys = (v, out = []) => {
  if (Array.isArray(v)) v.forEach((x) => allKeys(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); allKeys(x, out); }
  return out;
};

describe('GET /categories', () => {
  test('returns the database categories in a stable order with animal counts', async () => {
    const res = await get('/categories');
    assert.equal(res.status, 200);
    const cats = res.body.data.categories;
    assert.deepEqual(cats.map((c) => c.name), ['Mammals', 'Birds', 'Reptiles', 'Amphibians', 'Fish']);
    assert.deepEqual(cats.map((c) => c.animalCount), [5, 3, 3, 2, 2]);
    assert.deepEqual(Object.keys(cats[0]).sort(), ['animalCount', 'description', 'id', 'name']);
    assert.deepEqual((await get('/categories')).body, res.body, 'same order every time');
  });

  test('is driven by the database, not a hardcoded list', async () => {
    await query("INSERT INTO categories (name, description) VALUES ('Insects', 'Six-legged')");
    const res = await get('/categories');
    assert.equal(res.body.data.categories.at(-1).name, 'Insects');
    assert.equal(res.body.data.categories.at(-1).animalCount, 0);
    await query("DELETE FROM categories WHERE name = 'Insects'");
  });
});

describe('GET /animals: listing and pagination', () => {
  test('returns seeded data with default pagination (12 per page, sorted by name)', async () => {
    const res = await get('/animals');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.animals.length, 12);
    assert.deepEqual(res.body.data.pagination, { page: 1, limit: 12, total: 15, totalPages: 2 });
    const n = names(res);
    assert.deepEqual(n, [...n].sort((a, b) => a.localeCompare(b, 'en')));
  });

  test('pages do not overlap and together cover every animal exactly once', async () => {
    const p1 = names(await get('/animals?limit=6&page=1'));
    const p2 = names(await get('/animals?limit=6&page=2'));
    const p3 = names(await get('/animals?limit=6&page=3'));
    assert.deepEqual([p1.length, p2.length, p3.length], [6, 6, 3]);
    assert.equal(new Set([...p1, ...p2, ...p3]).size, 15);
  });

  test('ordering is stable across repeated calls', async () => {
    assert.deepEqual((await get('/animals?limit=5')).body, (await get('/animals?limit=5')).body);
  });

  test('a page beyond the end returns an empty list with correct totals', async () => {
    const res = await get('/animals?page=99');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.animals, []);
    assert.equal(res.body.data.pagination.total, 15);
  });

  test('limit of 50 is allowed', async () => {
    const res = await get('/animals?limit=50');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.animals.length, 15);
  });

  for (const qs of ['limit=51', 'limit=0', 'limit=-1', 'limit=1.5', 'limit=abc', 'limit=', 'page=0', 'page=-1', 'page=x', 'page=1e3',
    'page=100001', 'sort=price', 'categoryId=abc', 'categoryId=0', 'q=' + 'a'.repeat(101), 'q=a&q=b', 'unknown=1', 'limit=10&limit=20']) {
    test(`rejects invalid query "${qs.slice(0, 40)}"`, async () => {
      const res = await get(`/animals?${qs}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details.length >= 1);
    });
  }

  test('sort options work', async () => {
    const desc = names(await get('/animals?sort=name_desc&limit=50'));
    assert.deepEqual(desc, [...desc].sort((a, b) => b.localeCompare(a, 'en')));
    const newest = (await get('/animals?sort=newest&limit=50')).body.data.animals;
    assert.equal(newest.length, 15);
  });

  test('every list item uses the camelCase summary shape with a primary image URL', async () => {
    const res = await get('/animals?limit=50');
    for (const a of res.body.data.animals) {
      assert.deepEqual(Object.keys(a).sort(), SUMMARY_KEYS);
      assert.ok(a.primaryImage.url.startsWith(getPublicBaseUrl() + '/animals/'), a.primaryImage.url);
      assert.ok(a.primaryImage.url.endsWith('/primary.jpg'));
      assert.equal(a.primaryImage.isPrimary, true);
      assert.ok(a.shortDescription.length <= 161);
    }
  });

  test('no snake_case fields appear anywhere in list or detail responses', async () => {
    const bodies = [(await get('/animals?limit=50')).body, (await get('/animals/1')).body, (await get('/categories')).body];
    for (const key of bodies.flatMap((b) => allKeys(b))) assert.ok(!key.includes('_'), `snake_case key leaked: ${key}`);
  });
});

describe('GET /animals: search and category filter', () => {
  test('matches common names, case-insensitively and partially', async () => {
    assert.deepEqual(names(await get('/animals?q=tiger')), ['Bengal Tiger']);
    assert.deepEqual(names(await get('/animals?q=TIGER')), ['Bengal Tiger']);
    assert.deepEqual(names(await get('/animals?q=eleph')), ['African Elephant']);
  });

  test('matches scientific names', async () => {
    assert.deepEqual(names(await get('/animals?q=Panthera')), ['Bengal Tiger', 'Snow Leopard']);
    assert.deepEqual(names(await get('/animals?q=ailuropoda')), ['Giant Panda']);
    assert.deepEqual(names(await get('/animals?q=Varanus%20komodoensis')), ['Komodo Dragon']);
  });

  test('trims the search text; blank search means no filter', async () => {
    assert.deepEqual(names(await get('/animals?q=%20%20tiger%20%20')), ['Bengal Tiger']);
    assert.equal((await get('/animals?q=%20%20')).body.data.pagination.total, 15);
  });

  test('no match returns an empty list, not an error', async () => {
    const res = await get('/animals?q=unicorn');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.animals, []);
    assert.equal(res.body.data.pagination.totalPages, 0);
  });

  test('SQL wildcards and injection strings are treated as literal text', async () => {
    for (const q of ['%', '_', '\\', "' OR '1'='1", "tiger'; DROP TABLE animals;--", '%tiger%']) {
      const res = await get(`/animals?q=${encodeURIComponent(q)}`);
      assert.equal(res.status, 200, q);
      assert.deepEqual(res.body.data.animals, [], `"${q}" must match nothing`);
    }
    assert.equal((await query('SELECT count(*)::int AS n FROM animals')).rows[0].n, 15, 'animals table intact');
  });

  test('filters by category', async () => {
    const birds = (await get('/categories')).body.data.categories.find((c) => c.name === 'Birds');
    const res = await get(`/animals?categoryId=${birds.id}`);
    assert.equal(res.body.data.pagination.total, 3);
    assert.ok(res.body.data.animals.every((a) => a.category.name === 'Birds'));
    assert.deepEqual(names(res), ['Bald Eagle', 'Greater Flamingo', 'Indian Peafowl']);
  });

  test('combines search, category and pagination', async () => {
    const cats = (await get('/categories')).body.data.categories;
    const mammals = cats.find((c) => c.name === 'Mammals').id;
    const reptiles = cats.find((c) => c.name === 'Reptiles').id;
    assert.deepEqual(names(await get(`/animals?q=panthera&categoryId=${mammals}`)), ['Bengal Tiger', 'Snow Leopard']);
    assert.deepEqual(names(await get(`/animals?q=panthera&categoryId=${reptiles}`)), []);
    const res = await get(`/animals?categoryId=${mammals}&limit=2&page=3`);
    assert.equal(res.body.data.animals.length, 1);
    assert.deepEqual(res.body.data.pagination, { page: 3, limit: 2, total: 5, totalPages: 3 });
  });

  test('an unknown category id returns an empty list', async () => {
    const res = await get('/animals?categoryId=99999');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.pagination.total, 0);
  });
});

describe('GET /animals/:id and /animals/slug/:slug', () => {
  test('returns the full profile by id and by slug, identically', async () => {
    const id = await animalIdBySlug('bengal-tiger');
    const byId = await get(`/animals/${id}`);
    const bySlug = await get('/animals/slug/bengal-tiger');
    assert.equal(byId.status, 200);
    assert.equal(bySlug.status, 200);
    assert.deepEqual(byId.body, bySlug.body);
    const a = byId.body.data.animal;
    assert.deepEqual(Object.keys(a).sort(), DETAIL_KEYS);
    assert.equal(a.commonName, 'Bengal Tiger');
    assert.equal(a.scientificName, 'Panthera tigris tigris');
    assert.equal(a.category.name, 'Mammals');
    assert.equal(a.conservationStatus, 'Endangered');
    assert.ok(a.description && a.habitat && a.geographicDistribution && a.diet && a.averageLifespan);
    assert.ok(Array.isArray(a.interestingFacts) && a.interestingFacts.length >= 2);
  });

  test('includes all images, primary first, with correct URLs built from configuration', async () => {
    const a = (await get('/animals/slug/giant-panda')).body.data.animal;
    assert.equal(a.images.length, 3);
    assert.equal(a.images[0].isPrimary, true);
    assert.equal(a.images.filter((i) => i.isPrimary).length, 1);
    const base = getPublicBaseUrl();
    assert.deepEqual(a.images.map((i) => i.url).sort(), [
      `${base}/animals/giant-panda/gallery-1.jpg`,
      `${base}/animals/giant-panda/gallery-2.jpg`,
      `${base}/animals/giant-panda/primary.jpg`,
    ]);
    for (const i of a.images) assert.deepEqual(Object.keys(i).sort(), ['attribution', 'id', 'imageType', 'isPrimary', 'url']);
  });

  test('does not expose bucket names, object keys or credentials', async () => {
    const text = JSON.stringify((await get('/animals/slug/giant-panda')).body) + JSON.stringify((await get('/animals?limit=50')).body);
    assert.ok(!/bucket|object_?key|secret|access_?key|password/i.test(text));
  });

  test('every seeded animal is reachable by its id and its slug', async () => {
    const all = (await get('/animals?limit=50')).body.data.animals;
    for (const s of all) {
      assert.equal((await get(`/animals/${s.id}`)).body.data.animal.slug, s.slug);
      assert.equal((await get(`/animals/slug/${s.slug}`)).body.data.animal.id, s.id);
    }
  });

  test('unknown id or slug returns 404 ANIMAL_NOT_FOUND', async () => {
    for (const path of ['/animals/999999', '/animals/slug/no-such-animal']) {
      const res = await get(path);
      assert.equal(res.status, 404, path);
      assert.deepEqual(res.body, { success: false, error: { message: 'Animal not found', code: 'ANIMAL_NOT_FOUND' } });
    }
  });

  for (const path of ['/animals/abc', '/animals/0', '/animals/-1', '/animals/1.5', '/animals/99999999999999999999', '/animals/slug/Bad_Slug', '/animals/slug/UPPER', '/animals/slug/a--b']) {
    test(`rejects malformed path ${path}`, async () => {
      const res = await get(path);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    });
  }

  test('a slug that looks like SQL is rejected by validation', async () => {
    assert.equal((await get(`/animals/slug/${encodeURIComponent("x'; DROP TABLE animals;--")}`)).status, 400);
  });
});

describe('image URL construction', () => {
  test('builds URLs from configuration + key and encodes path segments', () => {
    const base = getPublicBaseUrl();
    assert.equal(animalImageUrl('animals/bengal-tiger/primary.jpg'), `${base}/animals/bengal-tiger/primary.jpg`);
    assert.equal(animalImageUrl('animals/a b/c#d.svg'), `${base}/animals/a%20b/c%23d.svg`);
  });

  test('never produces a public URL for private or suspicious keys', () => {
    for (const key of ['observations/user-submissions/1/photo.jpg', 'private/x.png', '../animals/x.svg', 'animals/../observations/x.jpg', '', null, undefined, 42]) {
      assert.equal(animalImageUrl(key), null, String(key));
    }
  });
});
