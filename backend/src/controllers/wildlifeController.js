import * as wildlife from '../services/wildlifeService.js';
import { sendSuccess } from '../utils/response.js';

export async function listCategories(req, res) {
  return sendSuccess(res, { categories: await wildlife.listCategories() });
}

export async function listAnimals(req, res) {
  return sendSuccess(res, await wildlife.listAnimals(req.validatedQuery));
}

export async function getAnimalById(req, res) {
  return sendSuccess(res, { animal: await wildlife.getAnimalById(req.validatedParams.id) });
}

export async function getAnimalBySlug(req, res) {
  return sendSuccess(res, { animal: await wildlife.getAnimalBySlug(req.validatedParams.slug) });
}
