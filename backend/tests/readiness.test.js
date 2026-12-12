import './helpers/env.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

// Point at a port nothing listens on BEFORE the app loads.
process.env.DB_PORT = '1';
const { createApp } = await import('../src/app.js');
const { closePool } = await import('../src/database/pool.js');
after(closePool);

test('GET /ready returns 503 NOT_READY when the database is unreachable, without leaking details', async () => {
  const res = await request(createApp()).get('/ready');
  assert.equal(res.status, 503);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'NOT_READY');
  const text = JSON.stringify(res.body);
  assert.ok(!/localhost|fauntrail|password|ECONNREFUSED/i.test(text), 'response must not leak connection details');
});

test('GET /health still works when the database is down', async () => {
  const res = await request(createApp()).get('/health');
  assert.equal(res.status, 200);
});
