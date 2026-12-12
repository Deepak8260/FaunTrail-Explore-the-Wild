import { CreateBucketCommand, HeadBucketCommand, DeleteObjectsCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import { getStorageClient } from '../../src/services/storageService.js';
import { getStorageConfig } from '../../src/config/storage.js';

const bucket = () => {
  const b = getStorageConfig().bucket;
  if (!b.startsWith('fauntrail-test')) throw new Error(`Refusing to use bucket "${b}" in tests`);
  return b;
};

// Creates the dedicated test bucket if needed and empties it. Requires the local storage container to be running.
export async function setupTestBucket() {
  const s3 = getStorageClient();
  try { await s3.send(new HeadBucketCommand({ Bucket: bucket() })); } catch { await s3.send(new CreateBucketCommand({ Bucket: bucket() })); }
  await clearTestBucket();
}

export async function clearTestBucket() {
  const s3 = getStorageClient();
  for (;;) {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket() }));
    if (!r.Contents?.length) return;
    await s3.send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: r.Contents.map((o) => ({ Key: o.Key })) } }));
  }
}

// Writes an object with the server's own credentials (simulates a storage-side event the API did not see).
export const rawPut = (key, body, contentType) =>
  getStorageClient().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }));
