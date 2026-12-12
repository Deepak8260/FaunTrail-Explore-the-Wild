import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { setupTestBucket, clearTestBucket, rawPut } from './helpers/storage.js';
import { signUp } from './helpers/users.js';
import { png, jpeg, webp, html, presign, complete, putToStorage, uploadPhoto } from './helpers/images.js';
import { headObject } from '../src/services/storageService.js';

const app = createApp();
const MAX = 5 * 1024 * 1024;
before(async () => { await setupTestDatabase(); await setupTestBucket(); });
beforeEach(resetData);
after(async () => { await clearTestBucket(); await closePool(); });

const req = (token, body) => presign(app, token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200, ...body });

describe('POST /uploads/presign', () => {
  test('requires authentication', async () => {
    const res = await req(null);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  test('returns a presigned PUT URL, required headers and a safe upload id', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await req(u.token);
    assert.equal(res.status, 201);
    const d = res.body.data;
    assert.match(d.uploadId, /^[0-9a-f-]{36}$/);
    assert.equal(d.method, 'PUT');
    assert.deepEqual(d.headers, { 'Content-Type': 'image/png' });
    assert.equal(d.maxBytes, MAX);
    assert.ok(new URL(d.url).searchParams.get('X-Amz-Signature'));
    assert.ok(new Date(d.urlExpiresAt) > new Date() && new Date(d.urlExpiresAt) <= new Date(Date.now() + 301_000), 'URL is short-lived (<= 5 min)');
    assert.ok(new Date(d.intentExpiresAt) > new Date(d.urlExpiresAt));
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  test('the server generates the object key: observations/user-submissions/<userId>/<uuid>.<ext>', async () => {
    const u = await signUp(app, 'a@example.com');
    for (const [type, ext] of [['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]) {
      const res = await req(u.token, { contentType: type });
      const { rows } = await query('SELECT * FROM upload_intents WHERE public_id = $1', [res.body.data.uploadId]);
      assert.match(rows[0].object_key, new RegExp(`^observations/user-submissions/${u.id}/[0-9a-f-]{36}\\.${ext}$`));
      assert.equal(rows[0].status, 'pending');
      assert.equal(rows[0].user_id, u.id);
      assert.ok(new URL(res.body.data.url).pathname.endsWith(rows[0].object_key), 'URL points at that key');
    }
  });

  for (const [label, body] of [
    ['GIF', { contentType: 'image/gif' }], ['SVG', { contentType: 'image/svg+xml' }], ['PDF', { contentType: 'application/pdf' }],
    ['HTML', { contentType: 'text/html' }], ['empty type', { contentType: '' }], ['uppercase type', { contentType: 'IMAGE/PNG' }],
    ['unknown purpose', { purpose: 'avatar' }], ['animal purpose', { purpose: 'animal_image' }],
    ['size 0', { sizeBytes: 0 }], ['negative size', { sizeBytes: -5 }], ['fractional size', { sizeBytes: 10.5 }],
    ['string size', { sizeBytes: '200' }], ['size over the limit', { sizeBytes: MAX + 1 }], ['huge size', { sizeBytes: 2 ** 40 }],
  ]) {
    test(`rejects ${label}`, async () => {
      const u = await signUp(app, 'a@example.com');
      const res = await req(u.token, body);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    });
  }

  test('accepts exactly the maximum size and states the limit when exceeded', async () => {
    const u = await signUp(app, 'a@example.com');
    assert.equal((await req(u.token, { sizeBytes: MAX })).status, 201);
    const over = await req(u.token, { sizeBytes: MAX + 1 });
    assert.match(over.body.error.details[0].message, /maximum is 5 MB/);
  });

  test('rejects arbitrary bucket, key or user input instead of ignoring it', async () => {
    const u = await signUp(app, 'a@example.com');
    const other = await signUp(app, 'b@example.com');
    for (const extra of [{ bucket: 'other-bucket' }, { key: 'animals/x.svg' }, { objectKey: 'observations/user-submissions/1/x.png' },
      { path: '../x' }, { userId: other.id }, { prefix: 'animals/' }]) {
      const res = await req(u.token, extra);
      assert.equal(res.status, 400, JSON.stringify(extra));
    }
    assert.equal((await query('SELECT count(*)::int AS n FROM upload_intents')).rows[0].n, 0, 'no intent was created');
  });

  test('limits unfinished uploads per user', async () => {
    const u = await signUp(app, 'a@example.com');
    for (let i = 0; i < 20; i++) assert.equal((await req(u.token)).status, 201);
    const res = await req(u.token);
    assert.equal(res.status, 429);
    assert.equal(res.body.error.code, 'TOO_MANY_PENDING_UPLOADS');
    const other = await signUp(app, 'b@example.com');
    assert.equal((await req(other.token)).status, 201, 'the cap is per user');
  });
});

describe('browser-style upload to storage', () => {
  test('PUT with the returned headers succeeds for JPEG, PNG and WebP', async () => {
    const u = await signUp(app, 'a@example.com');
    for (const [type, make] of [['image/jpeg', jpeg], ['image/png', png], ['image/webp', webp]]) {
      const data = make(500);
      const res = await presign(app, u.token, { purpose: 'observation_image', contentType: type, sizeBytes: data.length });
      assert.equal((await putToStorage(res.body.data, data)).status, 200, type);
    }
  });

  test('storage rejects a wrong type or a different size than declared', async () => {
    const u = await signUp(app, 'a@example.com');
    const data = png(500);
    const mk = async () => (await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 500 })).body.data;
    assert.equal((await putToStorage(await mk(), data, { 'Content-Type': 'image/jpeg' })).status, 403);
    assert.equal((await putToStorage(await mk(), png(501))).status, 403);
    assert.equal((await putToStorage(await mk(), png(499))).status, 403);
  });

  test('CORS: the real bucket answers the browser origin on preflight and on the PUT itself', async (t) => {
    // Uses the development bucket's CORS configuration (created by docker compose); no objects are written there.
    const origin = process.env.CORS_ORIGIN?.split(',')[0] ?? 'http://localhost:5173';
    const url = `${process.env.STORAGE_ENDPOINT}/fauntrail-assets/observations/user-submissions/0/cors-check.png`;
    const pre = await fetch(url, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type' } });
    if (pre.status === 404) return t.skip('development bucket not present');
    assert.equal(pre.headers.get('access-control-allow-origin'), origin);
    assert.match(pre.headers.get('access-control-allow-methods'), /PUT/);
    const evil = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'PUT' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
  });
});

describe('POST /uploads/complete', () => {
  test('requires authentication and a valid upload id', async () => {
    assert.equal((await complete(app, null, '00000000-0000-4000-8000-000000000000')).status, 401);
    const u = await signUp(app, 'a@example.com');
    for (const bad of ['not-a-uuid', '', 123, null]) assert.equal((await complete(app, u.token, bad)).status, 400, String(bad));
    const extra = await request(app).post('/api/v1/uploads/complete').set('Authorization', `Bearer ${u.token}`).send({ uploadId: '00000000-0000-4000-8000-000000000000', objectKey: 'x' });
    assert.equal(extra.status, 400, 'extra fields (like objectKey) are rejected');
  });

  test('verifies the stored object and marks the upload completed', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/jpeg', sizeBytes: 400 });
    await putToStorage(res.body.data, jpeg(400));
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.data, { uploadId: res.body.data.uploadId, status: 'completed', contentType: 'image/jpeg', sizeBytes: 400 });
    const { rows } = await query('SELECT status, etag, completed_at FROM upload_intents');
    assert.equal(rows[0].status, 'completed');
    assert.ok(rows[0].etag && rows[0].completed_at);
  });

  test('is idempotent: completing twice succeeds twice', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    assert.equal((await complete(app, u.token, id)).status, 200);
  });

  test("a user cannot complete another user's upload (answered as 'not found')", async () => {
    const a = await signUp(app, 'a@example.com');
    const b = await signUp(app, 'b@example.com');
    const res = await presign(app, a.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(res.body.data, png(200));
    const stolen = await complete(app, b.token, res.body.data.uploadId);
    assert.equal(stolen.status, 404);
    assert.equal(stolen.body.error.code, 'UPLOAD_NOT_FOUND');
    assert.equal((await query('SELECT status FROM upload_intents')).rows[0].status, 'pending', "A's upload is untouched");
    assert.equal((await complete(app, a.token, res.body.data.uploadId)).status, 200, 'A can still complete it');
  });

  test('an unknown upload id is 404', async () => {
    const u = await signUp(app, 'a@example.com');
    assert.equal((await complete(app, u.token, '00000000-0000-4000-8000-000000000000')).body.error.code, 'UPLOAD_NOT_FOUND');
  });

  test('a missing object (failed or skipped browser upload) is reported, and the user can retry', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    const early = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(early.status, 422);
    assert.equal(early.body.error.code, 'UPLOAD_OBJECT_MISSING');
    assert.equal((await query('SELECT status FROM upload_intents')).rows[0].status, 'pending', 'intent is still usable');
    await putToStorage(res.body.data, png(200));
    assert.equal((await complete(app, u.token, res.body.data.uploadId)).status, 200);
  });

  test('an oversized object is rejected and deleted (storage-side write bypassing the signed size)', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    const { rows } = await query('SELECT object_key FROM upload_intents');
    await rawPut(rows[0].object_key, png(MAX + 10), 'image/png');
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(done.status, 422);
    assert.equal(done.body.error.code, 'UPLOAD_SIZE_MISMATCH');
    assert.equal(await headObject(rows[0].object_key), null, 'bad object removed from storage');
    assert.equal((await query('SELECT status FROM upload_intents')).rows[0].status, 'rejected');
  });

  test('a wrong content type on the stored object is rejected and deleted', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    const { rows } = await query('SELECT object_key FROM upload_intents');
    await rawPut(rows[0].object_key, png(200), 'text/html');
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(done.body.error.code, 'UPLOAD_TYPE_MISMATCH');
    assert.equal(await headObject(rows[0].object_key), null);
  });

  test('a file that is not really an image is rejected even if declared as one', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    assert.equal((await putToStorage(res.body.data, html(200))).status, 200, 'storage accepts it: type and size match what was signed');
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(done.status, 422);
    assert.equal(done.body.error.code, 'UPLOAD_INVALID_IMAGE');
    const { rows } = await query('SELECT object_key, status FROM upload_intents');
    assert.equal(await headObject(rows[0].object_key), null);
    assert.equal(rows[0].status, 'rejected');
  });

  test('a rejected upload cannot be reused or completed later', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(res.body.data, html(200));
    await complete(app, u.token, res.body.data.uploadId);
    const again = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'UPLOAD_REJECTED');
  });

  test('an expired upload intent returns 410', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(res.body.data, png(200));
    await query("UPDATE upload_intents SET expires_at = now() - interval '1 minute'");
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.equal(done.status, 410);
    assert.equal(done.body.error.code, 'UPLOAD_EXPIRED');
  });

  test('responses never include object keys or the bucket name', async () => {
    const u = await signUp(app, 'a@example.com');
    const res = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await putToStorage(res.body.data, png(200));
    const done = await complete(app, u.token, res.body.data.uploadId);
    assert.ok(!/user-submissions|bucket|objectKey/i.test(JSON.stringify(done.body)));
  });
});
