import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.UPLOAD_URL_TTL_SECONDS = '1'; // set BEFORE the app loads
const { createApp } = await import('../src/app.js');
const { setupTestDatabase, resetData, closePool } = await import('./helpers/db.js');
const { setupTestBucket, clearTestBucket } = await import('./helpers/storage.js');
const { signUp } = await import('./helpers/users.js');
const { presign, complete, putToStorage, png } = await import('./helpers/images.js');

const app = createApp();
before(async () => { await setupTestDatabase(); await setupTestBucket(); await resetData(); });
after(async () => { await clearTestBucket(); await closePool(); });

test('an expired presigned URL is refused by storage; completion reports the missing object; a fresh upload then works', async () => {
  const u = await signUp(app, 'a@example.com');
  const first = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal((await putToStorage(first.body.data, png(200))).status, 403, 'URL expired');

  const done = await complete(app, u.token, first.body.data.uploadId);
  assert.equal(done.status, 422);
  assert.equal(done.body.error.code, 'UPLOAD_OBJECT_MISSING');

  const second = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
  assert.equal((await putToStorage(second.body.data, png(200))).status, 200);
  assert.equal((await complete(app, u.token, second.body.data.uploadId)).status, 200);
});
