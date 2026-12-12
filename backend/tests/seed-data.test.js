import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listMigrationFiles } from '../src/database/migrate.js';
import { loadCredits, attributionFor } from '../src/database/seed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'database/seeds/data.json'), 'utf8'));
const credits = await loadCredits();
const STATUSES = ['Least Concern', 'Near Threatened', 'Vulnerable', 'Endangered', 'Critically Endangered',
  'Extinct in the Wild', 'Data Deficient', 'Not Evaluated'];

test('seed defines the five required categories', () => {
  assert.deepEqual(data.categories.map((c) => c.name).sort(), ['Amphibians', 'Birds', 'Fish', 'Mammals', 'Reptiles']);
});

test('seed has at least 15 animals with unique slugs', () => {
  assert.ok(data.animals.length >= 15);
  assert.equal(new Set(data.animals.map((a) => a.slug)).size, data.animals.length);
});

test('every animal is complete, valid, and has its image files', () => {
  const cats = new Set(data.categories.map((c) => c.name));
  for (const a of data.animals) {
    for (const f of ['commonName', 'scientificName', 'slug', 'description', 'habitat', 'geographicDistribution', 'diet', 'averageLifespan']) {
      assert.ok(typeof a[f] === 'string' && a[f].length > 0, `${a.slug}: missing ${f}`);
    }
    assert.match(a.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${a.slug}: bad slug`);
    assert.ok(cats.has(a.category), `${a.slug}: unknown category`);
    assert.ok(STATUSES.includes(a.conservationStatus), `${a.slug}: bad status`);
    assert.ok(a.interestingFacts.length >= 2, `${a.slug}: needs facts`);
    for (const n of ['primary', 'gallery-1', 'gallery-2']) {
      const file = path.join(root, 'database/seeds/images', a.slug, `${n}.jpg`);
      assert.ok(fs.existsSync(file), `${a.slug}: missing ${n}.jpg`);
      const head = fs.readFileSync(file).subarray(0, 3);
      assert.deepEqual([...head], [0xff, 0xd8, 0xff], `${a.slug}/${n}.jpg is not a JPEG`);
      assert.ok(credits.has(`${a.slug}/${n}.jpg`), `${a.slug}/${n}.jpg has no entry in image-credits.csv`);
    }
  }
});

test('every category has at least two animals', () => {
  for (const c of data.categories) {
    assert.ok(data.animals.filter((a) => a.category === c.name).length >= 2, `${c.name} has too few`);
  }
});

test('migrations are numbered, gap-free and sorted numerically', async () => {
  const files = await listMigrationFiles();
  assert.ok(files.length >= 6);
  files.forEach((f, i) => assert.equal(parseInt(f, 10), i + 1, `unexpected number in ${f}`));
});

test('schema.sql contains every migration', () => {
  const schema = fs.readFileSync(path.join(root, 'database/schema.sql'), 'utf8');
  for (const f of fs.readdirSync(path.join(root, 'database/migrations')).filter((x) => x.endsWith('.sql'))) {
    assert.ok(schema.includes(`===== ${f} =====`), `schema.sql is missing ${f}; run scripts/build-schema.sh`);
  }
});

test('every image credit names an author, a licence and a source, and builds a caption', () => {
  assert.equal(credits.size, data.animals.length * 3);
  for (const [key, c] of credits) {
    assert.ok(c.author && c.license && /^https:\/\//.test(c.source_url), `${key}: incomplete credit`);
    assert.match(attributionFor(c), /^Photo by .+ \(.+\), via Wikimedia Commons$/);
  }
});
