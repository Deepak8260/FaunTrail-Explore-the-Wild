import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { authenticate, requireRole, assertOwner } from '../src/middleware/authenticate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { register, validUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';

// A tiny app that exercises the reusable middleware the way later phases will.
const guarded = express();
guarded.get('/admin-only', authenticate, requireRole('admin'), (req, res) => res.json({ ok: true, role: req.user.role }));
guarded.get('/any-user', authenticate, (req, res) => res.json({ ok: true }));
guarded.get('/records/:ownerId', authenticate, (req, res) => {
  assertOwner(req, Number(req.params.ownerId));
  res.json({ ok: true });
});
guarded.get('/records-admin/:ownerId', authenticate, (req, res) => {
  assertOwner(req, Number(req.params.ownerId), { allowAdmin: true });
  res.json({ ok: true });
});
guarded.use(errorHandler);

const api = createApp();
before(setupTestDatabase);
beforeEach(resetData);
after(closePool);

const signUp = async (email) => (await register(api, validUser({ email }))).body.data;
const get = (path, token) => {
  const r = request(guarded).get(path);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

describe('requireRole("admin")', () => {
  test('rejects unauthenticated requests with 401', async () => {
    assert.equal((await get('/admin-only')).status, 401);
  });

  test('rejects an ordinary user with 403 FORBIDDEN', async () => {
    const { accessToken } = await signUp('user@example.com');
    const res = await get('/admin-only', accessToken);
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
    assert.equal((await get('/any-user', accessToken)).status, 200);
  });

  test('allows an admin', async () => {
    const { user, accessToken } = await signUp('boss@example.com');
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [user.id]);
    const res = await get('/admin-only', accessToken);
    assert.equal(res.status, 200);
    assert.equal(res.body.role, 'admin');
  });

  test('a demoted admin loses access immediately, even with a still-valid token', async () => {
    const { user, accessToken } = await signUp('boss@example.com');
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [user.id]);
    assert.equal((await get('/admin-only', accessToken)).status, 200);
    await query("UPDATE users SET role = 'user' WHERE id = $1", [user.id]);
    assert.equal((await get('/admin-only', accessToken)).status, 403);
  });
});

describe('assertOwner', () => {
  test('allows the owner, blocks other users', async () => {
    const a = await signUp('a@example.com');
    const b = await signUp('b@example.com');
    assert.equal((await get(`/records/${a.user.id}`, a.accessToken)).status, 200);
    const res = await get(`/records/${a.user.id}`, b.accessToken);
    assert.equal(res.status, 403);
  });

  test('admins pass only when explicitly allowed', async () => {
    const a = await signUp('a@example.com');
    const boss = await signUp('boss@example.com');
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [boss.user.id]);
    assert.equal((await get(`/records/${a.user.id}`, boss.accessToken)).status, 403);
    assert.equal((await get(`/records-admin/${a.user.id}`, boss.accessToken)).status, 200);
  });
});

test('public registration cannot produce an admin by any request shape', async () => {
  for (const body of [{ role: 'admin' }, { role: 'ADMIN' }, { roles: ['admin'] }, { isAdmin: true }]) {
    const res = await register(api, { ...validUser(), ...body });
    assert.equal(res.status, 400);
  }
  assert.equal((await query("SELECT count(*)::int AS n FROM users WHERE role = 'admin'")).rows[0].n, 0);
});
