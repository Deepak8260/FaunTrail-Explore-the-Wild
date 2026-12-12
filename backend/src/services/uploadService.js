import crypto from 'node:crypto';
import * as intents from '../models/uploadIntentModel.js';
import * as storage from './storageService.js';
import { config } from '../config/index.js';
import { detectImageType } from '../utils/imageMagic.js';
import { AppError, notFound, conflict } from '../utils/AppError.js';

const { maxBytes, urlTtlSeconds, intentTtlMs, maxPendingPerUser, allowedContentTypes } = config.uploads;

// Step 1: the browser asks permission to upload. The server decides the key, size limit and expiry.
export async function createUpload(user, { purpose, contentType, sizeBytes }) {
  if ((await intents.countActivePending(user.id)) >= maxPendingPerUser) {
    throw new AppError(429, 'Too many unfinished uploads. Finish or wait for them to expire.', 'TOO_MANY_PENDING_UPLOADS');
  }
  // observations/user-submissions/<userId>/<random uuid>.<ext>  -- nothing here comes from the client except the extension class.
  const objectKey = `${storage.OBSERVATION_PREFIX}${user.id}/${crypto.randomUUID()}.${allowedContentTypes[contentType]}`;
  const presigned = await storage.createPresignedUpload({ key: objectKey, contentType, sizeBytes, expiresInSeconds: urlTtlSeconds });
  const intent = await intents.create({
    userId: user.id,
    purpose,
    objectKey,
    contentType,
    sizeBytes,
    expiresAt: new Date(Date.now() + intentTtlMs),
  });
  return {
    uploadId: intent.publicId,
    method: presigned.method,
    url: presigned.url,
    headers: presigned.headers,
    maxBytes,
    urlExpiresAt: presigned.expiresAt,
    intentExpiresAt: intent.expiresAt,
  };
}

const failed = async (intent, status, message, code) => {
  // The object is bad: remove it (it is not referenced by anything) and burn the intent so it cannot be reused.
  await storage.deleteObject(intent.objectKey).catch(() => {});
  await intents.markRejected(intent.id);
  return new AppError(status, message, code);
};

// Step 2: after the browser has uploaded, the server verifies what is really in storage.
export async function completeUpload(user, uploadId) {
  const intent = await intents.findOwned(uploadId, user.id);
  if (!intent) throw notFound('Upload not found', 'UPLOAD_NOT_FOUND'); // also the answer for someone else's upload

  const result = () => ({ uploadId: intent.publicId, status: 'completed', contentType: intent.contentType, sizeBytes: intent.sizeBytes });
  if (intent.status === 'completed') return result(); // safe to retry after a network failure
  if (intent.status === 'rejected') throw conflict('This upload was rejected. Start a new upload.', 'UPLOAD_REJECTED');
  if (new Date(intent.expiresAt) <= new Date()) throw new AppError(410, 'This upload has expired. Start a new upload.', 'UPLOAD_EXPIRED');

  const head = await storage.headObject(intent.objectKey);
  if (!head) throw new AppError(422, 'No uploaded file was found. Upload the file and try again.', 'UPLOAD_OBJECT_MISSING');

  if (head.size > maxBytes || head.size !== intent.sizeBytes) {
    throw await failed(intent, 422, 'The uploaded file size does not match what was declared.', 'UPLOAD_SIZE_MISMATCH');
  }
  if (head.contentType !== intent.contentType) {
    throw await failed(intent, 422, 'The uploaded file type does not match what was declared.', 'UPLOAD_TYPE_MISMATCH');
  }
  // The declared type could be a lie: check the actual file signature.
  const detected = detectImageType(await storage.readFirstBytes(intent.objectKey));
  if (detected !== intent.contentType) {
    throw await failed(intent, 422, 'The uploaded file is not a valid JPEG, PNG or WebP image.', 'UPLOAD_INVALID_IMAGE');
  }

  if (!(await intents.markCompleted(intent.id, head.etag))) {
    const fresh = await intents.findOwned(uploadId, user.id); // lost a race with a concurrent completion
    if (fresh?.status === 'completed') return result();
    throw conflict('This upload can no longer be completed.', 'UPLOAD_REJECTED');
  }
  return result();
}

// Called when an upload is attached to an observation: the object must still be exactly what was verified.
// (A presigned URL stays valid for a few minutes, so the file could have been replaced after verification.)
export async function assertUnchangedSinceVerified(intent) {
  const head = await storage.headObject(intent.objectKey);
  if (!head || head.size !== intent.sizeBytes || head.contentType !== intent.contentType || head.etag !== intent.etag) {
    throw new AppError(422, 'A photograph changed or went missing after it was verified. Please upload it again.', 'UPLOAD_MODIFIED');
  }
}
