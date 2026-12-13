import { test } from 'node:test';
import assert from 'node:assert/strict';

// getStorageConfig caches per process; this file runs in its own process, so each case sets env then imports fresh.
const base = { STORAGE_BUCKET: 'fauntrail-assets-abc123', STORAGE_PUBLIC_BASE_URL: 'https://cdn.example.com', STORAGE_REGION: 'ap-south-1' };
const load = async (env) => {
  // Empty strings (not deletion): the config module loads the developer's .env, and dotenv never overrides defined variables.
  for (const k of ['STORAGE_ENDPOINT', 'STORAGE_PUBLIC_ENDPOINT', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY']) process.env[k] = '';
  process.env.STORAGE_FORCE_PATH_STYLE = 'false';
  process.env.STORAGE_PROVIDER = 'local';
  Object.assign(process.env, base, env);
  const m = await import(`../src/config/storage.js?${Math.random()}`);
  return m.getStorageConfig();
};

test('AWS S3 configuration: no endpoint, no static keys, virtual-host style, SDK default credential chain', async () => {
  const c = await load({ STORAGE_PROVIDER: 's3', STORAGE_FORCE_PATH_STYLE: 'false' });
  assert.equal(c.provider, 's3');
  assert.equal(c.endpoint, undefined);
  assert.equal(c.credentials, undefined, 'undefined credentials = the SDK uses the EC2 instance role');
  assert.equal(c.forcePathStyle, false);
  assert.equal(c.publicBaseUrl, 'https://cdn.example.com');
});

test('AWS S3 configuration refuses static access keys', async () => {
  await assert.rejects(load({ STORAGE_PROVIDER: 's3', STORAGE_ACCESS_KEY_ID: 'AKIAEXAMPLE', STORAGE_SECRET_ACCESS_KEY: 'secret' }), /must not use static keys/);
  await assert.rejects(load({ STORAGE_PROVIDER: 's3', STORAGE_ACCESS_KEY_ID: 'AKIAEXAMPLE' }), /must not use static keys/);
});

test('local configuration needs an endpoint and keys, and uses path-style addressing', async () => {
  await assert.rejects(load({ STORAGE_PROVIDER: 'local' }), /Local storage requires/);
  const c = await load({ STORAGE_PROVIDER: 'local', STORAGE_ENDPOINT: 'http://localhost:9000', STORAGE_ACCESS_KEY_ID: 'k', STORAGE_SECRET_ACCESS_KEY: 's', STORAGE_FORCE_PATH_STYLE: 'true' });
  assert.equal(c.endpoint, 'http://localhost:9000');
  assert.deepEqual(c.credentials, { accessKeyId: 'k', secretAccessKey: 's' });
  assert.equal(c.forcePathStyle, true);
});

test('the public base URL has trailing slashes removed', async () => {
  const c = await load({ STORAGE_PROVIDER: 's3', STORAGE_PUBLIC_BASE_URL: 'https://cdn.example.com///' });
  assert.equal(c.publicBaseUrl, 'https://cdn.example.com');
});

test('presigned links can be built for a browser-reachable endpoint different from the one the backend uses', async () => {
  process.env.STORAGE_PUBLIC_ENDPOINT = 'http://localhost:9000';
  const c = await load({ STORAGE_PROVIDER: 'local', STORAGE_ENDPOINT: 'http://storage:9000', STORAGE_ACCESS_KEY_ID: 'k', STORAGE_SECRET_ACCESS_KEY: 's', STORAGE_PUBLIC_ENDPOINT: 'http://localhost:9000', STORAGE_FORCE_PATH_STYLE: 'true' });
  assert.equal(c.endpoint, 'http://storage:9000');
  assert.equal(c.publicEndpoint, 'http://localhost:9000');
  const { createPresignedUpload } = await import(`../src/services/storageService.js?${Math.random()}`);
  const up = await createPresignedUpload({ key: 'observations/user-submissions/1/123e4567-e89b-12d3-a456-426614174000.jpg', contentType: 'image/jpeg', sizeBytes: 10, expiresInSeconds: 60 });
  assert.ok(up.url.startsWith('http://localhost:9000/'), up.url);
  const plain = await load({ STORAGE_PROVIDER: 'local', STORAGE_ENDPOINT: 'http://localhost:9000', STORAGE_ACCESS_KEY_ID: 'k', STORAGE_SECRET_ACCESS_KEY: 's' });
  assert.equal(plain.publicEndpoint, undefined, 'unset by default: nothing changes for the normal setup');
});
