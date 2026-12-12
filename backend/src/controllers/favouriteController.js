import * as favourites from '../services/favouriteService.js';
import { sendSuccess } from '../utils/response.js';

// The user id always comes from the authenticated session, never from the URL or body,
// so a user cannot read or change anyone else's favourites.
export async function list(req, res) {
  return sendSuccess(res, { favourites: await favourites.list(req.user.id) });
}

export async function add(req, res) {
  return sendSuccess(res, { favourite: await favourites.add(req.user.id, req.validatedParams.animalId) }, 201);
}

export async function remove(req, res) {
  return sendSuccess(res, await favourites.remove(req.user.id, req.validatedParams.animalId));
}
