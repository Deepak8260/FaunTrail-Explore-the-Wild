import axios from 'axios';
import { api } from './api';
import { normalizeError } from './errors';

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // the server is the authority (UPLOAD_MAX_BYTES); this only gives instant feedback

const presign = (file) => api.post('/uploads/presign', { purpose: 'observation_image', contentType: file.type, sizeBytes: file.size });
const complete = (uploadId) => api.post('/uploads/complete', { uploadId });

// Sends the file straight to storage. A plain axios call on purpose: the API's Bearer token and cookies must NOT go to the storage host.
async function putToStorage({ url, headers }, file, onProgress, signal) {
  try {
    await axios.put(url, file, {
      headers,
      signal,
      withCredentials: false,
      timeout: 120000,
      onUploadProgress: (e) => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)); },
    });
  } catch (error) {
    if (axios.isCancel(error)) throw normalizeError(error);
    if (error.response?.status === 403) {
      throw { message: 'The upload link expired or the file was not accepted. Please try again.', code: 'UPLOAD_REFUSED', status: 403 };
    }
    throw { message: 'The photo could not be uploaded. Check your connection and try again.', code: 'UPLOAD_FAILED' };
  }
}

// presign -> direct upload -> server verification. Resolves to the verified uploadId to attach to an observation.
export async function uploadPhoto(file, { onProgress, signal } = {}) {
  const intent = await presign(file);
  await putToStorage(intent, file, onProgress, signal);
  const done = await complete(intent.uploadId);
  return done.uploadId;
}
