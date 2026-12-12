import 'dotenv/config';
import { z } from 'zod';

const boolish = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_SSL: boolish,
});

// Parsed lazily so the API can start/test without database settings until they are needed.
let cached;
export function getDatabaseConfig() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid database environment variables: ${details}`);
  }
  const e = parsed.data;
  cached = Object.freeze({
    host: e.DB_HOST,
    port: e.DB_PORT,
    database: e.DB_NAME,
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    ssl: e.DB_SSL ? { rejectUnauthorized: true } : false,
  });
  return cached;
}
