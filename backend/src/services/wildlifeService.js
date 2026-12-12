import * as animals from '../models/animalModel.js';
import * as categories from '../models/categoryModel.js';
import { notFound } from '../utils/AppError.js';

export const listCategories = () => categories.listAll();

export async function listAnimals({ q, categoryId, sort, page, limit }) {
  const { items, total } = await animals.list({ q: q || undefined, categoryId, sort, limit, offset: (page - 1) * limit });
  return {
    animals: items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getAnimalById(id) {
  const animal = await animals.findById(id);
  if (!animal) throw notFound('Animal not found', 'ANIMAL_NOT_FOUND');
  return animal;
}

export async function getAnimalBySlug(slug) {
  const animal = await animals.findBySlug(slug);
  if (!animal) throw notFound('Animal not found', 'ANIMAL_NOT_FOUND');
  return animal;
}
