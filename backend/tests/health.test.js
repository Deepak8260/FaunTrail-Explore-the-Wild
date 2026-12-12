import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDatabase, closePool } from './helpers/db.js';

const app = createApp();
before(setupTestDatabase);
after(closePool);

test('GET /health returns 200 with success envelope', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.status, 'ok');
});

test('GET /ready reports database ok when reachable', async () => {
  const res = await request(app).get('/ready');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.checks.database, 'ok');
});

test('unknown route returns consistent JSON error', async () => {
  const res = await request(app).get('/nope');
  assert.equal(res.status, 404);
  assert.deepEqual(Object.keys(res.body), ['success', 'error']);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('unknown API route returns JSON error', async () => {
  const res = await request(app).get('/api/v1/nope');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('malformed JSON body returns 400 JSON error', async () => {
  const res = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{bad');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'INVALID_JSON');
});
