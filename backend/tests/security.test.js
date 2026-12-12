import './helpers/env.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { config } from '../src/config/index.js';
import { setupTestDatabase, resetData, closePool } from './helpers/db.js';
import { register, validUser } from './helpers/auth.js';

const app = createApp();
before(setupTestDatabase);
beforeEach(resetData);
after(closePool);

test('sets Helmet security headers and hides x-powered-by', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.ok(res.headers['x-frame-options'] || res.headers['content-security-policy']);
  assert.ok(res.headers['strict-transport-security']);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('CORS allows the configured frontend origin with credentials', async () => {
  const origin = config.corsOrigins[0];
  const res = await request(app).get('/health').set('Origin', origin);
  assert.equal(res.headers['access-control-allow-origin'], origin);
  assert.equal(res.headers['access-control-allow-credentials'], 'true');
});

test('CORS does not grant any other origin', async () => {
  const res = await request(app).get('/health').set('Origin', 'https://evil.example');
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  const pre = await request(app).options('/api/v1/auth/refresh').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
  assert.equal(pre.headers['access-control-allow-origin'], undefined);
});

test('CORS preflight from the frontend allows the CSRF header', async () => {
  const pre = await request(app).options('/api/v1/auth/refresh').set('Origin', config.corsOrigins[0])
    .set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'x-requested-with,content-type');
  assert.equal(pre.headers['access-control-allow-origin'], config.corsOrigins[0]);
  assert.match(pre.headers['access-control-allow-headers'], /x-requested-with/i);
});

test('rejects oversized JSON bodies with 413', async () => {
  const res = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(200 * 1024) });
  assert.equal(res.status, 413);
  assert.equal(res.body.error.code, 'PAYLOAD_TOO_LARGE');
});

test('auth responses are not cacheable', async () => {
  const res = await register(app);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('validation errors never echo the submitted password', async () => {
  const res = await register(app, validUser({ email: 'bad', password: 'SuperSecret1' }));
  assert.equal(res.status, 400);
  assert.ok(!JSON.stringify(res.body).includes('SuperSecret1'));
});
