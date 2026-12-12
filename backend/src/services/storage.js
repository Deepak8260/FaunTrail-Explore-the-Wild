import { S3Client, PutObjectCommand, ListObjectsV2Command, HeadBucketCommand } from '@aws-sdk/client-s3';
import { getStorageConfig } from '../config/storage.js';

// One abstraction for local RustFS and Amazon S3: only configuration differs.
let client;
export function getStorageClient() {
  if (!client) {
    const c = getStorageConfig();
    client = new S3Client({
      region: c.region,
      endpoint: c.endpoint,
      forcePathStyle: c.forcePathStyle,
      credentials: c.credentials,
    });
  }
  return client;
}

export async function putObject({ key, body, contentType, cacheControl }) {
  const { bucket } = getStorageConfig();
  await getStorageClient().send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl })
  );
  return { bucket, key };
}

export async function listObjectKeys(prefix) {
  const { bucket } = getStorageConfig();
  const keys = [];
  let token;
  do {
    const res = await getStorageClient().send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token })
    );
    for (const o of res.Contents ?? []) keys.push(o.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

export async function checkBucket() {
  const { bucket } = getStorageConfig();
  await getStorageClient().send(new HeadBucketCommand({ Bucket: bucket }));
  return true;
}

export function publicUrlFor(key) {
  return `${getStorageConfig().publicBaseUrl}/${key}`;
}
