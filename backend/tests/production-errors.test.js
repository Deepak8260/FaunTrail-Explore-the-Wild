import './helpers/env.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'production';
process.env.DB_PORT = '1'; // forces a real unexpected error (database unreachable) on a normal request
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config/index.js');
const { closePool } = await import('../src/database/pool.js');
after(closePool);

test('production uses Secure cookies by default', () => {
  assert.equal(config.isProduction, true);
  assert.equal(config.auth.cookie.secure, true);
});

test('unexpected errors return a generic 500 with no stack, SQL, host or secrets', async (t) => {
  t.mock.method(console, 'error', () => {});
  const res = await request(createApp()).post('/api/v1/auth/register').send({ name: 'A', email: 'a@example.com', password: 'Password123' });
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, { success: false, error: { message: 'Internal server error', code: 'INTERNAL_ERROR' } });
  assert.ok(!/ECONNREFUSED|stack|\bat \w+|localhost|127\.0\.0\.1|password/i.test(JSON.stringify(res.body)));
});
