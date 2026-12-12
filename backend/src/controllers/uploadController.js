import * as uploads from '../services/uploadService.js';
import { sendSuccess } from '../utils/response.js';

export async function presign(req, res) {
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await uploads.createUpload(req.user, req.body), 201);
}

export async function complete(req, res) {
  return sendSuccess(res, await uploads.completeUpload(req.user, req.body.uploadId));
}
