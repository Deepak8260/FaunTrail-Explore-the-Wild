import { z } from 'zod';
import { wholeNumber } from './common.js';

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 12;
export const SORTS = ['name', 'name_desc', 'newest'];

// strictObject: unknown query parameters are rejected so typos are not silently ignored.
export const listAnimalsQuery = z.strictObject({
  q: z.string().trim().max(100, 'q must be at most 100 characters').optional(),
  categoryId: wholeNumber('categoryId', { min: 1, max: Number.MAX_SAFE_INTEGER }).optional(),
  sort: z.enum(SORTS, `sort must be one of: ${SORTS.join(', ')}`).default('name'),
  page: wholeNumber('page', { min: 1, max: 100000 }).default(1),
  limit: wholeNumber('limit', { min: 1, max: MAX_PAGE_SIZE }).default(DEFAULT_PAGE_SIZE),
});

export const slugParam = z.strictObject({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug must be lowercase letters, numbers and hyphens').max(100),
});

export const animalIdParam = z.strictObject({ animalId: wholeNumber('animalId', { min: 1, max: Number.MAX_SAFE_INTEGER }) });
