import pg from 'pg';
import { getDatabaseConfig } from '../config/database.js';

let pool;
export function getPool() {
  if (!pool) pool = new pg.Pool({ ...getDatabaseConfig(), max: 10 });
  return pool;
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
