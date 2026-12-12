import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { cleanupUploads } from '../src/jobs/cleanupUploads.js';
import { headObject, putObject } from '../src/services/storageService.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { setupTestBucket, clearTestBucket, rawPut } from './helpers/storage.js';
import { signUp } from './helpers/users.js';
import { png, presign, putToStorage, uploadPhoto, validObservation, createObservation } from './helpers/images.js';

const app = createApp();
before(async () => { await setupTestDatabase(); await setupTestBucket(); });
beforeEach(async () => { await resetData(); await clearTestBucket(); });
after(async () => { await clearTestBucket(); await closePool(); });

const quiet = { log: () => {} };
const keyOf = async (uploadId) => (await query('SELECT object_key FROM upload_intents WHERE public_id = $1', [uploadId])).rows[0].object_key;
const expire = (uploadId) => query("UPDATE upload_intents SET expires_at = now() - interval '3 hours' WHERE public_id = $1", [uploadId]);

// An upload that was presigned and uploaded but never attached to an observation.
async function abandoned(user) {
  const p = await presign(app, user.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
  await putToStorage(p.body.data, png(200));
  return p.body.data.uploadId;
}

describe('abandoned upload intents', () => {
  test('dry run (the default) reports but deletes nothing', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await abandoned(u);
    await expire(id);
    const r = await cleanupUploads(quiet);
    assert.equal(r.dryRun, true);
    assert.equal(r.abandonedIntents, 1);
    assert.equal(r.objectsDeleted, 0);
    assert.ok(await headObject(await keyOf(id)), 'object still there');
    assert.equal((await query('SELECT count(*)::int AS n FROM upload_intents')).rows[0].n, 1);
  });

  test('--apply removes the expired, unattached upload: object and intent row', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await abandoned(u);
    const key = await keyOf(id);
    await expire(id);
    const r = await cleanupUploads({ ...quiet, dryRun: false });
    assert.equal(r.objectsDeleted, 1);
    assert.equal(await headObject(key), null);
    assert.equal((await query('SELECT count(*)::int AS n FROM upload_intents')).rows[0].n, 0);
  });

  test('also handles an expired intent whose browser upload never happened (no object)', async () => {
    const u = await signUp(app, 'a@example.com');
    const p = await presign(app, u.token, { purpose: 'observation_image', contentType: 'image/png', sizeBytes: 200 });
    await expire(p.body.data.uploadId);
    const r = await cleanupUploads({ ...quiet, dryRun: false });
    assert.equal(r.abandonedIntents, 1);
    assert.equal(r.objectsDeleted, 0);
    assert.equal((await query('SELECT count(*)::int AS n FROM upload_intents')).rows[0].n, 0);
  });

  test('an intent still inside its window (or grace period) is never touched', async () => {
    const u = await signUp(app, 'a@example.com');
    const live = await abandoned(u);
    const justExpired = await abandoned(u);
    await query("UPDATE upload_intents SET expires_at = now() - interval '10 minutes' WHERE public_id = $1", [justExpired]); // inside the 1h grace
    const r = await cleanupUploads({ ...quiet, dryRun: false });
    assert.equal(r.abandonedIntents, 0);
    assert.ok(await headObject(await keyOf(live)));
    assert.ok(await headObject(await keyOf(justExpired)));
  });
});

describe('objects referenced by the database are never deleted', () => {
  test('an attached photo survives even when its intent is long expired and orphan age is zero', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await uploadPhoto(app, u.token);
    const key = await keyOf(id);
    assert.equal((await createObservation(app, u.token, validObservation([id]))).status, 201);
    await expire(id);
    const r = await cleanupUploads({ ...quiet, dryRun: false, orphanMinAgeMs: 0, graceMs: 0 });
    assert.equal(r.objectsDeleted, 0);
    assert.ok(await headObject(key), 'the observation photo is intact');
    assert.equal((await query('SELECT count(*)::int AS n FROM observation_images')).rows[0].n, 1);
    assert.equal((await query('SELECT count(*)::int AS n FROM upload_intents')).rows[0].n, 1, 'the referenced intent row is kept');
  });

  test('a photo attached to an observation is kept while an abandoned neighbour is removed', async () => {
    const u = await signUp(app, 'a@example.com');
    const kept = await uploadPhoto(app, u.token);
    await createObservation(app, u.token, validObservation([kept]));
    const lost = await abandoned(u);
    const lostKey = await keyOf(lost);
    await expire(kept); await expire(lost);
    await cleanupUploads({ ...quiet, dryRun: false });
    assert.ok(await headObject(await keyOf(kept)));
    assert.equal(await headObject(lostKey), null);
  });
});

describe('orphaned objects', () => {
  const orphanKey = (u) => `observations/user-submissions/${u.id}/11111111-1111-4111-8111-111111111111.png`;

  test('an object nothing references is deleted once old enough', async () => {
    const u = await signUp(app, 'a@example.com');
    await rawPut(orphanKey(u), png(100), 'image/png');
    const dry = await cleanupUploads({ ...quiet, orphanMinAgeMs: 0 });
    assert.equal(dry.orphanObjects, 1);
    assert.ok(await headObject(orphanKey(u)), 'dry run keeps it');
    await cleanupUploads({ ...quiet, dryRun: false, orphanMinAgeMs: 0 });
    assert.equal(await headObject(orphanKey(u)), null);
  });

  test('a fresh object is left alone by default (24 hour minimum age protects in-flight uploads)', async () => {
    const u = await signUp(app, 'a@example.com');
    await rawPut(orphanKey(u), png(100), 'image/png');
    const r = await cleanupUploads({ ...quiet, dryRun: false });
    assert.equal(r.orphanObjects, 0);
    assert.ok(await headObject(orphanKey(u)));
  });

  test('an object belonging to a live upload intent is not an orphan', async () => {
    const u = await signUp(app, 'a@example.com');
    const id = await abandoned(u);
    const r = await cleanupUploads({ ...quiet, dryRun: false, orphanMinAgeMs: 0 });
    assert.equal(r.orphanObjects, 0);
    assert.ok(await headObject(await keyOf(id)));
  });

  test('public animal images are out of reach', async () => {
    await putObject({ key: 'animals/test-animal/primary.svg', body: '<svg/>', contentType: 'image/svg+xml' });
    const r = await cleanupUploads({ ...quiet, dryRun: false, orphanMinAgeMs: 0, graceMs: 0 });
    assert.equal(r.orphanObjects, 0);
    const { listObjectKeys } = await import('../src/services/storageService.js');
    assert.deepEqual(await listObjectKeys('animals/'), ['animals/test-animal/primary.svg']);
  });
});
