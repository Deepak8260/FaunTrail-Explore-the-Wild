import './helpers/env.js';
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as storage from '../src/services/storageService.js';
import { setupTestBucket, clearTestBucket } from './helpers/storage.js';
import { png, html } from './helpers/images.js';

const key = (n = 1) => `${storage.OBSERVATION_PREFIX}42/00000000-0000-4000-8000-00000000000${n}.png`;
before(setupTestBucket);
after(clearTestBucket);

const put = (p, body, headers = p.headers) => fetch(p.url, { method: 'PUT', headers, body });

describe('presigned upload through the abstraction (RustFS locally, S3 in AWS)', () => {
  test('creates a URL that accepts the declared type and exact size', async () => {
    const data = png(300);
    const p = await storage.createPresignedUpload({ key: key(1), contentType: 'image/png', sizeBytes: data.length, expiresInSeconds: 60 });
    assert.equal(p.method, 'PUT');
    assert.deepEqual(p.headers, { 'Content-Type': 'image/png' });
    assert.equal((await put(p, data)).status, 200);
    const head = await storage.headObject(key(1));
    assert.equal(head.size, 300);
    assert.equal(head.contentType, 'image/png');
    assert.ok(head.etag);
  });

  test('storage itself rejects a different content type, a longer body and a shorter body (signed headers)', async () => {
    const data = png(300);
    const make = () => storage.createPresignedUpload({ key: key(2), contentType: 'image/png', sizeBytes: 300, expiresInSeconds: 60 });
    assert.equal((await put(await make(), data, { 'Content-Type': 'text/html' })).status, 403);
    assert.equal((await put(await make(), png(301))).status, 403);
    assert.equal((await put(await make(), png(299))).status, 403);
    assert.equal(await storage.headObject(key(2)), null, 'nothing was stored by the rejected attempts');
  });

  test('the URL stops working after it expires', async () => {
    const p = await storage.createPresignedUpload({ key: key(3), contentType: 'image/png', sizeBytes: 100, expiresInSeconds: 1 });
    await new Promise((r) => setTimeout(r, 2500));
    assert.equal((await put(p, png(100))).status, 403);
    assert.equal(await storage.headObject(key(3)), null);
  });

  test('refuses arbitrary keys: only server-shaped observation keys are signed', async () => {
    for (const bad of ['animals/bengal-tiger/primary.svg', '../etc/passwd', 'observations/user-submissions/../x.png', 'observations/user-submissions/1/x.png',
      'observations/user-submissions/abc/00000000-0000-4000-8000-000000000001.png', 'observations/user-submissions/1/00000000-0000-4000-8000-000000000001.svg', '', undefined]) {
      await assert.rejects(storage.createPresignedUpload({ key: bad, contentType: 'image/png', sizeBytes: 1, expiresInSeconds: 60 }), /server-generated/, String(bad));
    }
  });
});

describe('inspection, private read and delete', () => {
  test('headObject returns null for a missing object', async () => {
    assert.equal(await storage.headObject(key(9)), null);
  });

  test('readFirstBytes returns only the requested range', async () => {
    const data = png(300);
    const p = await storage.createPresignedUpload({ key: key(4), contentType: 'image/png', sizeBytes: 300, expiresInSeconds: 60 });
    await put(p, data);
    const first = await storage.readFirstBytes(key(4), 8);
    assert.equal(first.length, 8);
    assert.deepEqual(first, data.subarray(0, 8));
  });

  test('a presigned read URL works for a short time; the same object is NOT publicly readable', async () => {
    const p = await storage.createPresignedUpload({ key: key(5), contentType: 'image/png', sizeBytes: 150, expiresInSeconds: 60 });
    await put(p, png(150));
    const r = await storage.createPresignedRead({ key: key(5), contentType: 'image/png', expiresInSeconds: 60 });
    const ok = await fetch(r.url);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'image/png');
    assert.equal((await ok.arrayBuffer()).byteLength, 150);

    const publicUrl = `${process.env.STORAGE_ENDPOINT}/${process.env.STORAGE_BUCKET}/${key(5)}`;
    assert.equal((await fetch(publicUrl)).status, 403, 'private objects are not publicly readable');

    const quick = await storage.createPresignedRead({ key: key(5), contentType: 'image/png', expiresInSeconds: 1 });
    await new Promise((res) => setTimeout(res, 2500));
    assert.equal((await fetch(quick.url)).status, 403, 'read URL expired');
  });

  test('read URLs are refused for non-observation keys', async () => {
    await assert.rejects(storage.createPresignedRead({ key: 'animals/bengal-tiger/primary.svg', contentType: 'image/svg+xml', expiresInSeconds: 60 }), /server-generated/);
  });

  test('deleteObject removes an observation object and refuses anything else', async () => {
    const p = await storage.createPresignedUpload({ key: key(6), contentType: 'image/png', sizeBytes: 100, expiresInSeconds: 60 });
    await put(p, png(100));
    await storage.deleteObject(key(6));
    assert.equal(await storage.headObject(key(6)), null);
    await assert.rejects(storage.deleteObject('animals/bengal-tiger/primary.svg'), /server-generated/);
    await assert.rejects(storage.deleteObject('observations/user-submissions/'), /server-generated/);
  });

  test('listObjects returns keys with sizes and dates', async () => {
    const list = await storage.listObjects(storage.OBSERVATION_PREFIX);
    assert.ok(list.length >= 1);
    assert.ok(list.every((o) => o.key.startsWith(storage.OBSERVATION_PREFIX) && o.lastModified instanceof Date && o.size >= 0));
  });

  test('checkBucket succeeds against the configured bucket', async () => {
    assert.equal(await storage.checkBucket(), true);
  });
});

describe('public animal image URLs', () => {
  test('built from configuration; private and suspicious keys give null', () => {
    assert.match(storage.animalImageUrl('animals/a/b.svg'), /\/animals\/a\/b\.svg$/);
    assert.equal(storage.animalImageUrl(key(1)), null);
    assert.equal(storage.animalImageUrl('animals/../observations/x.png'), null);
  });
});

test('html bytes are stored faithfully (the API, not storage, decides they are not images)', async () => {
  const p = await storage.createPresignedUpload({ key: key(7), contentType: 'image/png', sizeBytes: 120, expiresInSeconds: 60 });
  assert.equal((await put(p, html(120))).status, 200);
  assert.equal((await storage.headObject(key(7))).size, 120);
});
