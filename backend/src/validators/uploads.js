import { z } from 'zod';
import { config } from '../config/index.js';

const types = Object.keys(config.uploads.allowedContentTypes);
const maxMb = (config.uploads.maxBytes / (1024 * 1024)).toFixed(config.uploads.maxBytes % (1024 * 1024) ? 2 : 0);

// strictObject: a client-supplied "bucket", "key", "path" or anything else is rejected, never ignored.
export const presignSchema = z.strictObject({
  purpose: z.enum(['observation_image'], 'purpose must be "observation_image"'),
  contentType: z.enum(types, `contentType must be one of: ${types.join(', ')}`),
  sizeBytes: z
    .number('sizeBytes must be a number')
    .int('sizeBytes must be a whole number')
    .min(1, 'sizeBytes must be at least 1')
    .max(config.uploads.maxBytes, `File is too large: the maximum is ${maxMb} MB`),
});

export const completeSchema = z.strictObject({ uploadId: z.uuid('uploadId must be a valid upload id') });
