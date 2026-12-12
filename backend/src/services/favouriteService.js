import * as favourites from '../models/favouriteModel.js';
import * as animals from '../models/animalModel.js';
import { conflict, notFound } from '../utils/AppError.js';

const animalMissing = () => notFound('Animal not found', 'ANIMAL_NOT_FOUND');

export const list = (userId) => favourites.listForUser(userId);

export async function add(userId, animalId) {
  if (!(await animals.exists(animalId))) throw animalMissing();
  let createdAt;
  try {
    createdAt = await favourites.add(userId, animalId);
  } catch (err) {
    if (err.code === '23503') throw animalMissing(); // animal deleted between the check and the insert
    throw err;
  }
  if (!createdAt) throw conflict('This animal is already in your favourites', 'ALREADY_FAVOURITED');
  return { animalId, createdAt };
}

export async function remove(userId, animalId) {
  if (!(await favourites.remove(userId, animalId))) throw notFound('This animal is not in your favourites', 'FAVOURITE_NOT_FOUND');
  return { animalId, removed: true };
}
