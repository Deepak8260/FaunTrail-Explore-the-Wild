import { z } from 'zod';

// Strict whole-number parser for query/path strings (rejects "1.5", "1e3", "-1", "abc", "").
export const wholeNumber = (label, { min, max }) =>
  z
    .string()
    .regex(/^\d{1,15}$/, `${label} must be a whole number`)
    .transform(Number)
    .pipe(z.number().min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`));

export const idParam = z.strictObject({ id: wholeNumber('id', { min: 1, max: Number.MAX_SAFE_INTEGER }) });
