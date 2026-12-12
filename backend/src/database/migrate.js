import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from './pool.js';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../database/migrations');
const LOCK_ID = 727274; // arbitrary constant: prevents two runners migrating at once

export async function listMigrationFiles(dir = MIGRATIONS_DIR) {
  const files = (await fs.readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f));
  return files.sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
}

export async function runMigrations({ dir = MIGRATIONS_DIR, log = console.log } = {}) {
  const client = await getPool().connect();
  const applied = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

    for (const file of await listMigrationFiles(dir)) {
      if (done.has(file)) {
        log(`skip   ${file} (already applied)`);
        continue;
      }
      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        log(`apply  ${file}`);
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        err.message = `Migration failed: ${file}: ${err.message}`;
        throw err;
      }
    }
    return applied;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const applied = await runMigrations();
    console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is up to date.');
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
