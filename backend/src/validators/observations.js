import { z } from 'zod';
import { config } from '../config/index.js';
import { wholeNumber } from './common.js';

const isRealDate = (v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const MIN_DATE = '1900-01-01';
const maxDate = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10); // tolerate time zones ahead of UTC

const text = (label, min, max) =>
  z.string(`${label} is required`).trim().min(min, `${label} must be at least ${min} characters`).max(max, `${label} must be at most ${max} characters`);

// strictObject: status, reviewedBy, reviewedAt, userId, bucket, key ... are rejected, never accepted.
export const createObservationSchema = z.strictObject({
  title: text('Title', 3, 150),
  description: text('Description', 10, 2000),
  location: text('Location', 2, 200),
  observationDate: z
    .string('Observation date is required')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Observation date must be in YYYY-MM-DD format')
    .refine(isRealDate, 'Observation date is not a real date')
    .refine((v) => v >= MIN_DATE, `Observation date must be on or after ${MIN_DATE}`)
    .refine((v) => v <= maxDate(), 'Observation date cannot be in the future'),
  uploadIds: z
    .array(z.uuid('Each upload id must be valid'))
    .min(1, 'Add at least one photograph')
    .max(config.uploads.maxImagesPerObservation, `At most ${config.uploads.maxImagesPerObservation} photographs are allowed`)
    .refine((a) => new Set(a).size === a.length, 'The same upload cannot be used twice'),
});

const STATUSES = ['pending', 'approved', 'rejected'];
const paging = {
  page: wholeNumber('page', { min: 1, max: 100000 }).default(1),
  limit: wholeNumber('limit', { min: 1, max: 50 }).default(12),
};

export const listObservationsQuery = z.strictObject({
  mine: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  status: z.enum(STATUSES, `status must be one of: ${STATUSES.join(', ')}`).optional(),
  ...paging,
});

export const adminListQuery = z.strictObject({
  status: z.enum([...STATUSES, 'all'], `status must be one of: ${[...STATUSES, 'all'].join(', ')}`).default('pending'),
  ...paging,
});

export const observationImageParams = z.strictObject({
  id: wholeNumber('id', { min: 1, max: Number.MAX_SAFE_INTEGER }),
  imageId: wholeNumber('imageId', { min: 1, max: Number.MAX_SAFE_INTEGER }),
});

export const reviewSchema = z
  .strictObject({
    decision: z.enum(['approved', 'rejected'], 'decision must be "approved" or "rejected"'),
    rejectionReason: z.string().trim().min(3, 'Reason must be at least 3 characters').max(500, 'Reason must be at most 500 characters').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.decision === 'rejected' && !v.rejectionReason) ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'A reason is required when rejecting' });
    if (v.decision === 'approved' && v.rejectionReason) ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'A reason is only allowed when rejecting' });
  });
