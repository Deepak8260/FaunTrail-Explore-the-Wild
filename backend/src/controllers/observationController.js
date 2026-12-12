import * as service from '../services/observationService.js';
import { sendSuccess } from '../utils/response.js';

// req.user comes ONLY from the verified session. The body can never name another user.
export async function create(req, res) {
  return sendSuccess(res, { observation: await service.createObservation(req.user, req.body) }, 201);
}

export async function list(req, res) {
  res.set('Vary', 'Authorization');
  return sendSuccess(res, await service.listObservations(req.user, req.validatedQuery));
}

export async function get(req, res) {
  res.set('Vary', 'Authorization');
  return sendSuccess(res, { observation: await service.getObservation(req.user, req.validatedParams.id) });
}

export async function imageUrl(req, res) {
  const { id, imageId } = req.validatedParams;
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, await service.getImageReadUrl(req.user, id, imageId));
}

export async function adminList(req, res) {
  return sendSuccess(res, await service.listForAdmin(req.validatedQuery));
}

export async function review(req, res) {
  return sendSuccess(res, { observation: await service.reviewObservation(req.user, req.validatedParams.id, req.body) });
}
