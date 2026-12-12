import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { setupTestBucket, clearTestBucket } from './helpers/storage.js';
import { signUp } from './helpers/users.js';
import { uploadPhoto, validObservation, createObservation } from './helpers/images.js';

const app = createApp();
before(async () => { await setupTestDatabase(); await setupTestBucket(); });
beforeEach(resetData);
after(async () => { await clearTestBucket(); await closePool(); });

const auth = (r, token) => (token ? r.set('Authorization', `Bearer ${token}`) : r);
const list = (token, qs = '') => auth(request(app).get(`/api/v1/admin/observations${qs}`), token);
const review = (id, token, body) => auth(request(app).patch(`/api/v1/admin/observations/${id}/review`), token).send(body);
const submit = async (u, title = 'Sighting') => (await createObservation(app, u.token, validObservation([await uploadPhoto(app, u.token)], { title }))).body.data.observation;

describe('admin-only access', () => {
  test('anonymous: 401; ordinary user: 403; on every admin route', async () => {
    const u = await signUp(app, 'a@example.com');
    const o = await submit(u);
    for (const call of [(t) => list(t), (t) => review(o.id, t, { decision: 'approved' })]) {
      assert.equal((await call(null)).status, 401);
      const res = await call(u.token);
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'FORBIDDEN');
    }
    assert.equal((await query('SELECT status FROM observations')).rows[0].status, 'pending', 'a normal user changed nothing');
  });

  test('a user cannot approve their own observation', async () => {
    const u = await signUp(app, 'a@example.com');
    const o = await submit(u);
    assert.equal((await review(o.id, u.token, { decision: 'approved' })).status, 403);
  });
});

describe('GET /admin/observations', () => {
  test('defaults to pending (oldest first) and filters by status', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const first = await submit(u, 'First');
    const second = await submit(u, 'Second');
    const third = await submit(u, 'Third');
    await review(second.id, admin.token, { decision: 'approved' });
    await review(third.id, admin.token, { decision: 'rejected', rejectionReason: 'Out of focus' });

    assert.deepEqual((await list(admin.token)).body.data.observations.map((o) => o.title), ['First']);
    assert.deepEqual((await list(admin.token, '?status=approved')).body.data.observations.map((o) => o.title), ['Second']);
    assert.deepEqual((await list(admin.token, '?status=rejected')).body.data.observations.map((o) => o.title), ['Third']);
    assert.equal((await list(admin.token, '?status=all')).body.data.pagination.total, 3);
    assert.equal(first.status, 'pending');
  });

  test('pending queue is oldest-first; other lists are newest-first', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    await submit(u, 'One'); await submit(u, 'Two'); await submit(u, 'Three');
    assert.deepEqual((await list(admin.token, '?status=pending')).body.data.observations.map((o) => o.title), ['One', 'Two', 'Three']);
    assert.deepEqual((await list(admin.token, '?status=all')).body.data.observations.map((o) => o.title), ['Three', 'Two', 'One']);
  });

  test('items include submitter and image info, never storage details; pagination works', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    await submit(u, 'One'); await submit(u, 'Two'); await submit(u, 'Three');
    const res = await list(admin.token, '?limit=2&page=2');
    assert.equal(res.body.data.observations.length, 1);
    assert.deepEqual(res.body.data.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });
    const item = res.body.data.observations[0];
    assert.deepEqual(item.submittedBy, { id: u.id, name: 'a' });
    assert.equal(item.imageCount, 1);
    assert.ok(!/user-submissions|bucket|object/i.test(JSON.stringify(res.body)));
  });

  for (const qs of ['?status=bogus', '?limit=51', '?page=0', '?mine=true']) {
    test(`rejects invalid query ${qs}`, async () => {
      const admin = await signUp(app, 'boss@example.com', { admin: true });
      assert.equal((await list(admin.token, qs)).status, 400);
    });
  }
});

describe('PATCH /admin/observations/:id/review', () => {
  test('approving records the reviewer and time, and makes the observation public', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    assert.equal((await request(app).get('/api/v1/observations')).body.data.pagination.total, 0);

    const res = await review(o.id, admin.token, { decision: 'approved' });
    assert.equal(res.status, 200);
    const done = res.body.data.observation;
    assert.equal(done.status, 'approved');
    assert.deepEqual(done.reviewedBy, { id: admin.id, name: 'boss' });
    assert.ok(done.reviewedAt);
    assert.equal(done.rejectionReason, null);

    const db = (await query('SELECT status, reviewed_by, reviewed_at, rejection_reason FROM observations')).rows[0];
    assert.equal(db.status, 'approved');
    assert.equal(db.reviewed_by, admin.id);
    assert.ok(db.reviewed_at);
    assert.equal((await request(app).get('/api/v1/observations')).body.data.pagination.total, 1, 'now publicly listed');
  });

  test('rejecting needs a reason, keeps the observation private, and tells the owner why', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    const missing = await review(o.id, admin.token, { decision: 'rejected' });
    assert.equal(missing.status, 400);
    assert.ok(missing.body.error.details.some((d) => d.field === 'rejectionReason'));
    assert.equal((await review(o.id, admin.token, { decision: 'rejected', rejectionReason: '  ' })).status, 400);

    const res = await review(o.id, admin.token, { decision: 'rejected', rejectionReason: 'The animal is not visible' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.observation.status, 'rejected');
    assert.equal((await request(app).get('/api/v1/observations')).body.data.pagination.total, 0, 'not public');
    assert.equal((await request(app).get(`/api/v1/observations/${o.id}`)).status, 404, 'not publicly viewable');
    const own = (await auth(request(app).get(`/api/v1/observations/${o.id}`), u.token)).body.data.observation;
    assert.equal(own.rejectionReason, 'The animal is not visible');
  });

  test('a reason is not allowed when approving', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    assert.equal((await review(o.id, admin.token, { decision: 'approved', rejectionReason: 'hmm' })).status, 400);
    assert.equal((await query('SELECT status FROM observations')).rows[0].status, 'pending');
  });

  test('only pending observations can be reviewed: a second decision is 409 and changes nothing', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    await review(o.id, admin.token, { decision: 'approved' });
    const again = await review(o.id, admin.token, { decision: 'rejected', rejectionReason: 'changed my mind' });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'ALREADY_REVIEWED');
    assert.equal((await query('SELECT status FROM observations')).rows[0].status, 'approved');
  });

  test('two admins reviewing at once: exactly one wins', async () => {
    const u = await signUp(app, 'a@example.com');
    const a1 = await signUp(app, 'boss1@example.com', { admin: true });
    const a2 = await signUp(app, 'boss2@example.com', { admin: true });
    const o = await submit(u);
    const [r1, r2] = await Promise.all([review(o.id, a1.token, { decision: 'approved' }), review(o.id, a2.token, { decision: 'rejected', rejectionReason: 'Not suitable' })]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  });

  test('unknown observation is 404; malformed id or body is 400', async () => {
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    assert.equal((await review(99999, admin.token, { decision: 'approved' })).status, 404);
    assert.equal((await review('abc', admin.token, { decision: 'approved' })).status, 400);
    for (const body of [{}, { decision: 'maybe' }, { decision: 'approved', status: 'approved' }, { decision: 'approved', reviewedBy: 1 }]) {
      assert.equal((await review(1, admin.token, body)).status, 400, JSON.stringify(body));
    }
  });

  test('a demoted admin immediately loses access', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    await query("UPDATE users SET role = 'user' WHERE id = $1", [admin.id]);
    assert.equal((await review(o.id, admin.token, { decision: 'approved' })).status, 403);
  });
});
