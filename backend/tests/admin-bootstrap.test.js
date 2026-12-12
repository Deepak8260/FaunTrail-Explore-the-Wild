import './helpers/env.js';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { bootstrapAdmin } from '../src/database/createAdmin.js';
import { hashPassword } from '../src/utils/password.js';
import * as users from '../src/models/userModel.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';

before(setupTestDatabase);
beforeEach(resetData);
after(closePool);

const env = (over = {}) => ({ NODE_ENV: 'test', ADMIN_NAME: 'Site Admin', ADMIN_EMAIL: 'Admin@Example.com', ADMIN_PASSWORD: 'AdminPass123', ...over });
const capture = () => { const lines = []; return { lines, log: (m) => lines.push(String(m)) }; };

test('creates an admin with a bcrypt-hashed password and a normalised email', async () => {
  const { log, lines } = capture();
  const r = await bootstrapAdmin({ env: env(), log });
  assert.deepEqual(r, { status: 'created', role: 'admin' });
  const { rows } = await query('SELECT email, role, password_hash FROM users');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'admin@example.com');
  assert.equal(rows[0].role, 'admin');
  assert.match(rows[0].password_hash, /^\$2[aby]\$/);
  assert.ok(!lines.join('\n').includes('AdminPass123'), 'password must never be logged');
});

test('rerunning does not reset the password of an existing admin', async () => {
  await bootstrapAdmin({ env: env(), log: () => {} });
  const before = (await query('SELECT password_hash FROM users')).rows[0].password_hash;
  const r = await bootstrapAdmin({ env: env({ ADMIN_PASSWORD: 'DifferentPass999' }), log: () => {} });
  assert.equal(r.status, 'exists');
  assert.equal((await query('SELECT password_hash FROM users')).rows[0].password_hash, before);
  assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 1);
});

test('does not promote or alter an existing ordinary user', async () => {
  await users.create({ name: 'Regular', email: 'admin@example.com', passwordHash: await hashPassword('UserPass123'), role: 'user' });
  const r = await bootstrapAdmin({ env: env(), log: () => {} });
  assert.deepEqual(r, { status: 'exists', role: 'user' });
  assert.equal((await query('SELECT role FROM users')).rows[0].role, 'user');
});

test('refuses to run in production unless deliberately enabled', async () => {
  await assert.rejects(bootstrapAdmin({ env: env({ NODE_ENV: 'production' }), log: () => {} }), /Refusing to create an admin in production/);
  assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0);
  const r = await bootstrapAdmin({ env: env({ NODE_ENV: 'production', ALLOW_PRODUCTION_ADMIN_BOOTSTRAP: 'true' }), log: () => {} });
  assert.equal(r.status, 'created');
});

test('rejects weak, placeholder or missing settings without creating anything', async () => {
  for (const over of [{ ADMIN_PASSWORD: 'weak' }, { ADMIN_PASSWORD: 'change-me-1234' }, { ADMIN_EMAIL: 'nope' }, { ADMIN_NAME: '' }, { ADMIN_PASSWORD: undefined }]) {
    await assert.rejects(bootstrapAdmin({ env: env(over), log: () => {} }), /Invalid admin settings|placeholder/);
  }
  assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0);
});

test('error messages never contain the password', async () => {
  try { await bootstrapAdmin({ env: env({ ADMIN_PASSWORD: 'weakpw' }), log: () => {} }); assert.fail('should throw'); }
  catch (e) { assert.ok(!e.message.includes('weakpw')); }
});
