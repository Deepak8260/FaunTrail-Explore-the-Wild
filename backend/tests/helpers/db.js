import pg from 'pg';
import { getDatabaseConfig } from '../../src/config/database.js';
import { getPool, closePool } from '../../src/database/pool.js';
import { runMigrations } from '../../src/database/migrate.js';

const cfg = () => getDatabaseConfig();

// Creates the test database if needed and applies migrations. Safe to call repeatedly.
export async function setupTestDatabase() {
  const { database } = cfg();
  if (!database.endsWith('_test')) throw new Error(`Refusing to run tests against "${database}"`);
  const admin = new pg.Client({ ...cfg(), database: 'postgres' });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (!rowCount) await admin.query(`CREATE DATABASE "${database}"`);
  } finally {
    await admin.end();
  }
  await runMigrations({ log: () => {} });
}

export async function resetData() {
  if (!cfg().database.endsWith('_test')) throw new Error('Refusing to truncate a non-test database');
  await getPool().query('TRUNCATE users, refresh_tokens, upload_intents, observations, observation_images RESTART IDENTITY CASCADE');
}

export const query = (text, params) => getPool().query(text, params);
export { closePool };
