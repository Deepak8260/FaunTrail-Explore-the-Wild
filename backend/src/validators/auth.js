import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254));

// bcrypt only uses the first 72 bytes, so longer passwords are rejected rather than silently truncated.
const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 bytes')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Password must contain at least one letter and one number');

const name = z.string().trim().min(1, 'Name is required').max(100, 'Name must be at most 100 characters');

// strictObject: unknown fields (for example "role") are rejected, never silently accepted.
export const registerSchema = z.strictObject({ name, email, password: newPassword });
export const loginSchema = z.strictObject({ email, password: z.string().min(1, 'Password is required').max(128) });
export const accountFields = { name, email, newPassword };
