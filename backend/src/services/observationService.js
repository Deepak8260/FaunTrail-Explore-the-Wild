import * as observations from '../models/observationModel.js';
import * as intents from '../models/uploadIntentModel.js';
import * as storage from './storageService.js';
import { assertUnchangedSinceVerified } from './uploadService.js';
import { withTransaction } from '../database/transaction.js';
import { getStorageConfig } from '../config/storage.js';
import { config } from '../config/index.js';
import { AppError, notFound, forbidden, conflict } from '../utils/AppError.js';

const pagination = (page, limit, total) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });
const levelFor = (row, viewer) => (viewer?.role === 'admin' ? 'admin' : viewer && viewer.id === row.user_id ? 'owner' : 'public');

// ---------- Create ----------
export async function createObservation(user, { title, description, location, observationDate, uploadIds }) {
  const { bucket } = getStorageConfig();
  let id;
  try {
    id = await withTransaction(async (db) => {
      const found = await intents.lockByPublicIds(uploadIds, db);
      // Someone else's upload id looks exactly like a non-existent one.
      const mine = found.filter((i) => i.userId === user.id);
      if (mine.length !== uploadIds.length) throw notFound('One or more uploads were not found', 'UPLOAD_NOT_FOUND');
      if (mine.some((i) => i.status !== 'completed')) throw conflict('Every photograph must finish uploading first', 'UPLOAD_NOT_COMPLETED');
      if (mine.some((i) => new Date(i.expiresAt) <= new Date())) throw new AppError(410, 'An upload has expired. Upload the photograph again.', 'UPLOAD_EXPIRED');
      if ((await intents.attachedIntentIds(mine.map((i) => i.id), db)).size) throw conflict('An upload has already been used', 'UPLOAD_ALREADY_USED');

      for (const i of mine) await assertUnchangedSinceVerified(i);

      const observationId = await observations.insert({ userId: user.id, title, description, location, observationDate }, db);
      for (const i of mine) {
        await observations.insertImage(
          { observationId, bucketName: bucket, objectKey: i.objectKey, uploadIntentId: i.id, contentType: i.contentType, sizeBytes: i.sizeBytes },
          db
        );
      }
      return observationId;
    });
  } catch (err) {
    if (err.code === '23505') throw conflict('An upload has already been used', 'UPLOAD_ALREADY_USED'); // unique(upload_intent_id) backstop
    throw err;
  }
  return getObservation(user, id);
}

// ---------- Read ----------
export async function listObservations(viewer, { mine, status, page, limit }) {
  const offset = (page - 1) * limit;
  if (mine) {
    if (!viewer) throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    const { rows, total } = await observations.listForUser(viewer.id, { status, limit, offset });
    return { observations: rows.map((r) => observations.toObservation(r, 'owner')), pagination: pagination(page, limit, total) };
  }
  // Public listing: approved only. Asking for another status without "mine" is not allowed.
  if (status && status !== 'approved') throw forbidden('Only approved observations are listed publicly. Use mine=true for your own.');
  const { rows, total } = await observations.listApproved({ limit, offset });
  return { observations: rows.map((r) => observations.toObservation(r, 'public')), pagination: pagination(page, limit, total) };
}

// Approved: anyone. Pending/rejected: owner or admin. Everyone else gets 404, so existence is not revealed.
export async function getObservation(viewer, id) {
  const row = await observations.findById(id);
  if (!row) throw notFound('Observation not found', 'OBSERVATION_NOT_FOUND');
  const level = levelFor(row, viewer);
  if (row.status !== 'approved' && level === 'public') throw notFound('Observation not found', 'OBSERVATION_NOT_FOUND');
  return observations.toObservation(row, level, await observations.imagesOf(id));
}

// ---------- Private image access ----------
// Checks, in order: authenticated (route) -> observation exists -> requester owns it or is admin -> the image belongs to it.
export async function getImageReadUrl(viewer, observationId, imageId) {
  const row = await observations.findById(observationId);
  if (!row) throw notFound('Observation not found', 'OBSERVATION_NOT_FOUND');
  const isOwnerOrAdmin = viewer.role === 'admin' || viewer.id === row.user_id;
  if (!isOwnerOrAdmin) {
    // Hidden observations do not exist as far as others are concerned; approved ones exist but their photos are private.
    if (row.status !== 'approved') throw notFound('Observation not found', 'OBSERVATION_NOT_FOUND');
    throw forbidden('Only the submitter or an administrator can view these photographs');
  }
  const image = await observations.findImageOf(observationId, imageId);
  if (!image) throw notFound('Image not found', 'IMAGE_NOT_FOUND');
  const signed = await storage.createPresignedRead({
    key: image.object_key,
    contentType: image.content_type,
    expiresInSeconds: config.uploads.privateReadTtlSeconds,
  });
  return { url: signed.url, expiresIn: signed.expiresIn, expiresAt: signed.expiresAt };
}

// ---------- Admin ----------
export async function listForAdmin({ status, page, limit }) {
  const { rows, total } = await observations.listForAdmin({ status, limit, offset: (page - 1) * limit });
  return { observations: rows.map((r) => observations.toObservation(r, 'admin')), pagination: pagination(page, limit, total) };
}

export async function reviewObservation(admin, id, { decision, rejectionReason }) {
  if (!(await observations.review({ id, decision, reviewerId: admin.id, rejectionReason }))) {
    const exists = await observations.findById(id);
    if (!exists) throw notFound('Observation not found', 'OBSERVATION_NOT_FOUND');
    throw conflict(`This observation was already ${exists.status}`, 'ALREADY_REVIEWED');
  }
  return getObservation(admin, id);
}
