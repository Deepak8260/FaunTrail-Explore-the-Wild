import pg from 'pg';
import { getDatabaseConfig } from '../config/database.js';

// BIGINT ids arrive as strings by default; ours are small, so expose them as numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
// DATE columns stay plain 'YYYY-MM-DD' strings (the default Date object would shift by time zone).
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

let pool;
export function getPool() {
  if (!pool) {
    pool = new pg.Pool({ ...getDatabaseConfig(), max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });
    // An idle client erroring must not crash the process. Log only the message, never connection settings.
    pool.on('error', (err) => console.error(`Database pool error: ${err.message}`));
  }
  return pool;
}

export async function closePool() {
  if (pool) {
    const p = pool;
    pool = undefined;
    await p.end();
  }
}

export async function checkDatabase() {
  await getPool().query('SELECT 1');
  return true;
}
