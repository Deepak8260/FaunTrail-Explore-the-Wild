import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { setupTestBucket, clearTestBucket } from './helpers/storage.js';
import { signUp } from './helpers/users.js';
import { png, html, presign, complete, putToStorage, uploadPhoto, validObservation, createObservation } from './helpers/images.js';

const app = createApp();
before(async () => { await setupTestDatabase(); await setupTestBucket(); });
beforeEach(resetData);
after(async () => { await clearTestBucket(); await closePool(); });

const auth = (r, token) => (token ? r.set('Authorization', `Bearer ${token}`) : r);
const get = (path, token) => auth(request(app).get(`/api/v1${path}`), token);
const review = (id, token, body) => auth(request(app).patch(`/api/v1/admin/observations/${id}/review`), token).send(body);

// helper: a user with one fully uploaded, submitted observation
async function submit(user, over = {}) {
  const ids = over.uploadIds ?? [await uploadPhoto(app, user.token)];
  const res = await createObservation(app, user.token, validObservation(ids, over.fields));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.observation;
}

describe('POST /observations: creation', () => {
  test('requires authentication', async () => {
    const res = await createObservation(app, null, validObservation(['00000000-0000-4000-8000-000000000000']));
    assert.equal(res.status, 401);
  });

  test('creates a PENDING observation owned by the caller, with its verified photo', async () => {
    const u = await signUp(app, 'a@example.com');
    const o = await submit(u);
    assert.equal(o.status, 'pending');
    assert.equal(o.title, 'Leopard near the river');
    assert.equal(o.observationDate, '2026-06-01', 'dates are plain YYYY-MM-DD strings');
    assert.equal(o.imageCount, 1);
    assert.equal(o.images.length, 1);
    assert.deepEqual(Object.keys(o.images[0]).sort(), ['contentType', 'id', 'sizeBytes']);
    assert.equal(o.reviewedAt, null);
    assert.equal(o.rejectionReason, null);

    const { rows } = await query('SELECT user_id, status, reviewed_by, reviewed_at FROM observations');
    assert.deepEqual(rows, [{ user_id: u.id, status: 'pending', reviewed_by: null, reviewed_at: null }]);
  });

  test('stores the bucket and object key privately and links the verified upload', async () => {
    const u = await signUp(app, 'a@example.com');
    await submit(u);
    const { rows } = await query('SELECT bucket_name, object_key, upload_intent_id, content_type, size_bytes FROM observation_images');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].bucket_name, 'fauntrail-test-uploads');
    assert.match(rows[0].object_key, new RegExp(`^observations/user-submissions/${u.id}/[0-9a-f-]{36}\\.png$`));
    assert.ok(rows[0].upload_intent_id);
    assert.equal(rows[0].content_type, 'image/png');
  });

  test('no response ever exposes object keys, bucket names or storage URLs', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    await review(o.id, admin.token, { decision: 'approved' });
    const bodies = [
      (await get(`/observations/${o.id}`, u.token)).body, (await get(`/observations/${o.id}`)).body,
      (await get('/observations')).body, (await get('/observations?mine=true', u.token)).body,
      (await get('/admin/observations?status=all', admin.token)).body,
    ];
    for (const b of bodies) assert.ok(!/user-submissions|fauntrail-test|objectKey|object_key|bucket|X-Amz/i.test(JSON.stringify(b)), JSON.stringify(b).slice(0, 200));
  });

  test('accepts several photographs (up to 5)', async () => {
    const u = await signUp(app, 'a@example.com');
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push(await uploadPhoto(app, u.token));
    const o = await submit(u, { uploadIds: ids });
    assert.equal(o.images.length, 3);
  });

  test('the client cannot set status, reviewer, review time, owner or storage fields (rejected, not ignored)', async () => {
    const u = await signUp(app, 'a@example.com');
    const other = await signUp(app, 'b@example.com');
    const id = await uploadPhoto(app, u.token);
    for (const extra of [{ status: 'approved' }, { reviewedBy: other.id }, { reviewed_by: other.id }, { reviewedAt: '2026-01-01' }, { rejectionReason: 'x' },
      { userId: other.id }, { user_id: other.id }, { bucket: 'x' }, { objectKey: 'animals/x.svg' }, { id: 1 }]) {
      const res = await createObservation(app, u.token, validObservation([id], extra));
      assert.equal(res.status, 400, JSON.stringify(extra));
    }
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 0);
    assert.equal((await createObservation(app, u.token, validObservation([id]))).status, 201, 'the upload was not consumed by the failures');
  });

  for (const [label, over, field] of [
    ['short title', { title: 'ab' }, 'title'], ['blank title', { title: '   ' }, 'title'], ['long title', { title: 'x'.repeat(151) }, 'title'],
    ['short description', { description: 'too short' }, 'description'], ['long description', { description: 'x'.repeat(2001) }, 'description'],
    ['short location', { location: 'x' }, 'location'], ['long location', { location: 'x'.repeat(201) }, 'location'],
    ['wrong date format', { observationDate: '01/06/2026' }, 'observationDate'], ['impossible date', { observationDate: '2026-02-30' }, 'observationDate'],
    ['future date', { observationDate: '2999-01-01' }, 'observationDate'], ['ancient date', { observationDate: '1800-01-01' }, 'observationDate'],
    ['missing date', { observationDate: undefined }, 'observationDate'], ['non-string title', { title: 123 }, 'title'],
    ['no uploads', { uploadIds: [] }, 'uploadIds'], ['too many uploads', { uploadIds: Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`) }, 'uploadIds'],
    ['non-uuid upload id', { uploadIds: ['abc'] }, 'uploadIds.0'], ['missing uploadIds', { uploadIds: undefined }, 'uploadIds'],
  ]) {
    test(`rejects ${label}`, async () => {
      const u = await signUp(app, 'a@example.com');
      const body = { ...validObservation(['00000000-0000-4000-8000-000000000001']), ...over };
      const res = await createObservation(app, u.token, body);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details.some((d) => d.field.startsWith(field)), JSON.stringify(res.body.error.details));
    });
  }

  test('rejects the same upload listed twice', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    assert.equal((await createObservation(app, u.token, validObservation([id, id]))).status, 400);
  });

  test('trims text fields; markup is stored as plain text, not interpreted', async () => {
    const u = await signUp(app, 'a@example.com');
    const o = await submit(u, { fields: { title: '  <b>Fox</b> by the road  ', description: '<script>alert(1)</script> sighting' } });
    assert.equal(o.title, '<b>Fox</b> by the road');
    assert.equal(o.description, '<script>alert(1)</script> sighting');
  });
});

describe('POST /observations: only verified, owned, unused uploads', () => {
  test("another user's upload cannot be attached (404, indistinguishable from unknown)", async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const id = await uploadPhoto(app, a.token);
    const res = await createObservation(app, b.token, validObservation([id]));
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'UPLOAD_NOT_FOUND');
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 0);
    assert.equal((await createObservation(app, a.token, validObservation([id]))).status, 201, 'the owner can still use it');
  });

  test('an unknown upload id is 404', async () => {
    const u = await signUp(app, 'a@example.com');
    assert.equal((await createObservation(app, u.token, validObservation(['00000000-0000-4000-8000-000000000000']))).body.error.code, 'UPLOAD_NOT_FOUND');
  });

  test('an upload that was never completed is refused', async () => {
    const u = await signUp(app, 'a@example.com');
    const p = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(p.body.data, png(200)); // uploaded, but /complete never called
    const res = await createObservation(app, u.token, validObservation([p.body.data.uploadId]));
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'UPLOAD_NOT_COMPLETED');
  });

  test('a rejected (fake image) upload is refused', async () => {
    const u = await signUp(app, 'a@example.com');
    const p = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(p.body.data, html(200));
    await complete(app, u.token, p.body.data.uploadId);
    assert.equal((await createObservation(app, u.token, validObservation([p.body.data.uploadId]))).body.error.code, 'UPLOAD_NOT_COMPLETED');
  });

  test('an upload can be used by one observation only', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    assert.equal((await createObservation(app, u.token, validObservation([id]))).status, 201);
    const again = await createObservation(app, u.token, validObservation([id]));
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'UPLOAD_ALREADY_USED');
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 1);
  });

  test('simultaneous submissions of one upload create exactly one observation', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    const results = await Promise.all(Array.from({ length: 5 }, () => createObservation(app, u.token, validObservation([id]))));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 4);
    assert.equal(results.filter((r) => r.status >= 500).length, 0);
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM observation_images')).rows[0].n, 1);
  });

  test('an expired upload is refused with 410', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    await query("UPDATE upload_intents SET expires_at = now() - interval '1 minute'");
    const res = await createObservation(app, u.token, validObservation([id]));
    assert.equal(res.status, 410);
    assert.equal(res.body.error.code, 'UPLOAD_EXPIRED');
  });

  test('a file replaced through the still-valid presigned URL after verification is detected', async () => {
    const u = await signUp(app, 'a@example.com');
    const data = png(300);
    const p = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: data.length });
    await putToStorage(p.body.data, data);
    await complete(app, u.token, p.body.data.uploadId);
    const swapped = Buffer.concat([Buffer.from('<html>'), Buffer.alloc(data.length - 6, 9)]); // same type + size, different bytes
    assert.equal((await putToStorage(p.body.data, swapped)).status, 200, 'storage allows re-PUT while the URL is valid');
    const res = await createObservation(app, u.token, validObservation([p.body.data.uploadId]));
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'UPLOAD_MODIFIED');
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 0);
  });

  test('a failed submission leaves no partial data (atomic)', async () => {
    const u = await signUp(app, 'a@example.com');
    const good = await uploadPhoto(app, u.token);
    const res = await createObservation(app, u.token, validObservation([good, '00000000-0000-4000-8000-000000000000']));
    assert.equal(res.status, 404);
    assert.equal((await query('SELECT count(*)::int AS n FROM observations')).rows[0].n, 0);
    assert.equal((await query('SELECT count(*)::int AS n FROM observation_images')).rows[0].n, 0);
  });
});

describe('visibility of observations', () => {
  test('anonymous visitors see only approved observations, in the public shape', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const pending = await submit(u);
    const toApprove = await submit(u, { fields: { title: 'Approved sighting' } });
    const toReject = await submit(u, { fields: { title: 'Rejected sighting' } });
    await review(toApprove.id, admin.token, { decision: 'approved' });
    await review(toReject.id, admin.token, { decision: 'rejected', rejectionReason: 'Blurry photograph' });

    const res = await get('/observations');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.observations.map((o) => o.title), ['Approved sighting']);
    assert.ok(!res.body.data.observations.some((o) => o.id === pending.id || o.id === toReject.id));
    assert.deepEqual(Object.keys(res.body.data.observations[0]).sort(),
      ['createdAt', 'description', 'id', 'imageCount', 'location', 'observationDate', 'status', 'submittedBy', 'title']);
    assert.deepEqual(res.body.data.observations[0].submittedBy, { name: 'a' }, 'display name only, never email or id');
    assert.equal(res.body.data.pagination.total, 1);
  });

  test('mine=true lists the owner’s observations in every status, and only theirs', async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o1 = await submit(a, { fields: { title: 'A pending' } });
    const o2 = await submit(a, { fields: { title: 'A rejected' } });
    await submit(b, { fields: { title: 'B pending' } });
    await review(o2.id, admin.token, { decision: 'rejected', rejectionReason: 'Not wildlife' });

    const mine = await get('/observations?mine=true', a.token);
    assert.deepEqual(mine.body.data.observations.map((o) => o.title), ['A rejected', 'A pending']);
    const rejected = mine.body.data.observations.find((o) => o.id === o2.id);
    assert.equal(rejected.rejectionReason, 'Not wildlife', 'the owner learns why');
    assert.ok(mine.body.data.observations.some((o) => o.id === o1.id));
    assert.deepEqual((await get('/observations?mine=true&status=pending', a.token)).body.data.observations.map((o) => o.title), ['A pending']);
    assert.deepEqual((await get('/observations?mine=true', b.token)).body.data.observations.map((o) => o.title), ['B pending']);
  });

  test('mine=true needs sign-in; asking for non-approved items publicly is refused', async () => {
    assert.equal((await get('/observations?mine=true')).status, 401);
    const res = await get('/observations?status=pending');
    assert.equal(res.status, 403);
    assert.equal((await get('/observations?status=approved')).status, 200);
  });

  for (const qs of ['limit=51', 'limit=0', 'page=0', 'page=x', 'status=bogus', 'mine=yes', 'unknown=1']) {
    test(`rejects invalid query "${qs}"`, async () => {
      assert.equal((await get(`/observations?${qs}`)).status, 400);
    });
  }

  test('detail: approved is public; pending and rejected are owner/admin only (404 for everyone else)', async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const pending = await submit(a);
    const rejected = await submit(a);
    const approved = await submit(a);
    await review(rejected.id, admin.token, { decision: 'rejected', rejectionReason: 'Duplicate' });
    await review(approved.id, admin.token, { decision: 'approved' });

    for (const o of [pending, rejected]) {
      assert.equal((await get(`/observations/${o.id}`, a.token)).status, 200, 'owner');
      assert.equal((await get(`/observations/${o.id}`, admin.token)).status, 200, 'admin');
      const other = await get(`/observations/${o.id}`, b.token);
      assert.equal(other.status, 404, 'other user');
      assert.equal(other.body.error.code, 'OBSERVATION_NOT_FOUND');
      assert.equal((await get(`/observations/${o.id}`)).status, 404, 'anonymous');
    }
    assert.equal((await get(`/observations/${approved.id}`)).status, 200, 'approved is public');
    const publicView = (await get(`/observations/${approved.id}`)).body.data.observation;
    assert.ok(!('rejectionReason' in publicView) && !('reviewedAt' in publicView));
    assert.deepEqual(publicView.images.map((i) => Object.keys(i)), [['id']], 'public sees image ids only');
  });

  test('detail shows admins who submitted and who reviewed', async () => {
    const a = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(a);
    await review(o.id, admin.token, { decision: 'approved' });
    const d = (await get(`/observations/${o.id}`, admin.token)).body.data.observation;
    assert.deepEqual(d.submittedBy, { id: a.id, name: 'a' });
    assert.deepEqual(d.reviewedBy, { id: admin.id, name: 'boss' });
  });

  test('unknown or malformed ids', async () => {
    assert.equal((await get('/observations/99999')).status, 404);
    for (const bad of ['abc', '0', '-1', '1.5']) assert.equal((await get(`/observations/${bad}`)).status, 400, bad);
  });

  test('a present-but-invalid token on a public endpoint is a 401, not silently anonymous', async () => {
    assert.equal((await get('/observations', 'garbage.token.value')).status, 401);
    const u = await signUp(app, 'a@example.com');
    const expired = jwt.sign({ sid: 1, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_ACCESS_SECRET, { subject: String(u.id), issuer: 'fauntrail', audience: 'fauntrail-web' });
    assert.equal((await get('/observations', expired)).body.error.code, 'TOKEN_EXPIRED');
  });

  test('deleting a user removes their observations, images and uploads', async () => {
    const a = await signUp(app, 'a@example.com');
    await submit(a);
    await query('DELETE FROM users WHERE id = $1', [a.id]);
    for (const t of ['observations', 'observation_images', 'upload_intents']) {
      assert.equal((await query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n, 0, t);
    }
  });
});

describe('GET /observations/:id/images/:imageId/url: private photo access', () => {
  test('the owner gets a short-lived URL for their pending observation, and it serves the photo', async () => {
    const u = await signUp(app, 'a@example.com');
    const data = png(321);
    const o = await submit(u, { uploadIds: [await uploadPhoto(app, u.token, { bytes: data })] });
    const res = await get(`/observations/${o.id}/images/${o.images[0].id}/url`, u.token);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.expiresIn, 300);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.ok(new Date(res.body.data.expiresAt) <= new Date(Date.now() + 301_000));
    const file = await fetch(res.body.data.url);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), data);
  });

  test('an administrator can view any observation’s photo', async () => {
    const u = await signUp(app, 'a@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(u);
    assert.equal((await get(`/observations/${o.id}/images/${o.images[0].id}/url`, admin.token)).status, 200);
  });

  test('requires authentication', async () => {
    const u = await signUp(app, 'a@example.com');
    const o = await submit(u);
    assert.equal((await get(`/observations/${o.id}/images/${o.images[0].id}/url`)).status, 401);
  });

  test('another user cannot get the URL: 404 for hidden observations, 403 for approved ones', async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const admin = await signUp(app, 'boss@example.com', { admin: true });
    const o = await submit(a);
    const path = `/observations/${o.id}/images/${o.images[0].id}/url`;
    assert.equal((await get(path, b.token)).status, 404, 'pending');
    await review(o.id, admin.token, { decision: 'approved' });
    const approved = await get(path, b.token);
    assert.equal(approved.status, 403, 'approved: exists publicly but the photo stays private');
    assert.equal(approved.body.error.code, 'FORBIDDEN');
    assert.equal((await get(path, a.token)).status, 200, 'owner still can');
  });

  test('the image must belong to the observation in the URL', async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const mine = await submit(a);
    const theirs = await submit(b);
    const res = await get(`/observations/${mine.id}/images/${theirs.images[0].id}/url`, a.token);
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'IMAGE_NOT_FOUND');
    assert.equal((await get(`/observations/${mine.id}/images/99999/url`, a.token)).status, 404);
    assert.equal((await get(`/observations/99999/images/1/url`, a.token)).status, 404);
  });

  test('the stored object is not publicly readable by its raw address', async () => {
    const u = await signUp(app, 'a@example.com');
    await submit(u);
    const { rows } = await query('SELECT bucket_name, object_key FROM observation_images');
    const raw = await fetch(`${process.env.STORAGE_ENDPOINT}/${rows[0].bucket_name}/${rows[0].object_key}`);
    assert.equal(raw.status, 403);
  });

  test('malformed ids are rejected', async () => {
    const u = await signUp(app, 'a@example.com');
    for (const path of ['/observations/abc/images/1/url', '/observations/1/images/x/url', '/observations/1/images/0/url']) {
      assert.equal((await get(path, u.token)).status, 400, path);
    }
  });
});
