import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { setupTestDatabase, resetData, closePool } from './helpers/db.js';
import { validUser } from './helpers/auth.js';

// Lower the limit BEFORE the app (and its limiters) are created.
process.env.RATE_LIMIT_AUTH_MAX = '3';
const { createApp } = await import('../src/app.js');
const app = createApp();

before(async () => { await setupTestDatabase(); await resetData(); });
after(closePool);

const post = (path, body) => request(app).post(`/api/v1/auth/${path}`).send(body);

test('successful logins do not count toward the login limit', async () => {
  assert.equal((await post('register', validUser())).status, 201);
  for (let i = 0; i < 6; i++) {
    assert.equal((await post('login', { email: 'test@example.com', password: 'Password123' })).status, 200, `login ${i}`);
  }
});

test('repeated failed logins are throttled with 429 in the standard envelope', async () => {
  const bad = { email: 'test@example.com', password: 'WrongPassword1' };
  for (let i = 0; i < 3; i++) assert.equal((await post('login', bad)).status, 401);
  const res = await post('login', bad);
  assert.equal(res.status, 429);
  assert.deepEqual(res.body, { success: false, error: { message: 'Too many requests. Please try again later.', code: 'RATE_LIMITED' } });
  assert.ok(res.headers['ratelimit'] || res.headers['ratelimit-policy'], 'standard rate-limit headers present');
});

test('registration is throttled separately', async () => {
  // 1 registration already used above; allow 2 more, then throttle.
  assert.equal((await post('register', validUser({ email: 'b@example.com' }))).status, 201);
  assert.equal((await post('register', validUser({ email: 'c@example.com' }))).status, 201);
  assert.equal((await post('register', validUser({ email: 'd@example.com' }))).status, 429);
});
